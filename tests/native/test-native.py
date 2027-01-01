"""Run with 64-bit Python after building the native library. No third-party dependencies."""
import ctypes as c
import math
from pathlib import Path
import sys
import unittest

dll = c.CDLL(str(Path(__file__).resolve().parents[2] / "native" / {"win32": "gfem.dll", "darwin": "libgfem.dylib"}.get(sys.platform, "libgfem.so")))


def setUpModule():
    dll.blood_thread_leave.restype = None
    if dll.blood_thread_enter() != 0:
        raise RuntimeError("Blood runtime initialization failed")
    unittest.addModuleCleanup(dll.blood_thread_leave)


def doubles(*values):
    return (c.c_double * len(values))(*values)


def indices(*values):
    return (c.c_uint32 * len(values))(*values)


def output(n):
    # Detect unwritten output slots even if their expected value is zero.
    return doubles(*([math.nan] * n))


class Native(unittest.TestCase):
    def invoke(self, name, *args, expected=1):
        fn = getattr(dll, "gfem_" + name)
        types, values = [], []
        for arg in args:
            if isinstance(arg, float):  # scalar dt
                types.append(c.c_double)
                values.append(arg)
            else:
                types.extend((c.POINTER(arg._type_), c.c_size_t))
                values.extend((arg, len(arg)))
        fn.argtypes = types
        fn.restype = c.c_int32
        status = fn(*values)
        self.assertEqual(dll.blood_last_trap_code(), 0, name)
        self.assertEqual(status, expected, name)

    def close(self, actual, expected):
        self.assertEqual(len(actual), len(expected))
        for i, (a, b) in enumerate(zip(actual, expected)):
            self.assertAlmostEqual(a, b, delta=1e-10, msg=f"entry {i}")

    def test_cube(self):
        x = doubles(*((i >> d) & 1 for i in range(8) for d in range(3)))
        h = indices(*range(8))
        fix = indices(*([0] * 24))
        self.invoke("mobility", x, h, fix, expected=-1)
        for i in (0, 1, 2, 4, 5, 8):
            fix[i] = 1
        self.invoke("mobility", x, h, fix)

        g, k, b = output(200), output(576), output(24)
        elastic = doubles(210000, .3, 0, 1)
        self.invoke("build", x, h, elastic, k, output(576), b, g)
        self.close(g[24::25], [.125] * 8)

        # Balanced unit tractions on the two x faces give uniaxial stress.
        forces = doubles(*([-.25, 0, 0, .25, 0, 0] * 4))
        fac, solved, internal, samples = output(576), output(24), output(24), output(65)
        self.invoke("prepare", k, fix, fac)
        self.invoke("rhs", k, fac, fix, b, forces, (c.c_double * 24)(), solved)
        self.invoke("sample", h, elastic, g, solved, internal, samples)
        self.close(internal, forces)
        self.close(samples[:7], [1, 0, 0, 0, 0, 0, 1])
        self.close([samples[-1]], [.5 / elastic[0]])

        temperatures = output(32)
        self.invoke("thermal", h, g, doubles(3, 4), indices(*([0] * 8)),
                    doubles(*([20] * 8)), doubles(*([1] * 8)),
                    doubles(.25, .5), temperatures)
        self.close(temperatures, [20 + .5 * (i // 8) for i in range(32)])

        # Compare a uniform shear patch against the material point solution.
        p = doubles(210000, .3, 250, 1200)
        point = output(49)
        strain = doubles(*p, 0, 0, 0, .01, 0, 0, *([0] * 7))
        self.invoke("j2", strain, point)
        mu = p[0] / (2 * (1 + p[1]))
        dp = (math.sqrt(3) * mu * .01 - p[2]) / (3 * mu + p[3])
        self.close([point[48], point[3]], [dp, (p[2] + p[3] * dp) / math.sqrt(3)])
        u = (c.c_double * 24)()
        for i in range(8):
            u[3*i] = .01 * x[3*i+1]
        old = (c.c_double * 56)()
        candidate, stresses = output(56), output(48)
        self.invoke("j2solid", h, g, p, u, old, output(576), output(24),
                    candidate, stresses)
        self.close(stresses, point[:6] * 8)
        self.close(candidate, point[42:] * 8)
        self.close(old, [0] * 56)

    def test_radial(self):
        u = output(9)
        self.invoke("radial", doubles(.3, 2), u)
        self.close([u[0], u[-1]], [1.9065465640073276, 1.2132732820036785])

    def test_dynamic_and_stop(self):
        oscillator = doubles(1), doubles(1), indices(0), doubles(0, 2), 2.0
        states = output(6)
        self.invoke("dynamic", *oscillator, states)
        self.close(states, [0, 0, 0, 1, 1, 1])
        # At dt=2, u=v=a. Solve 2u + 2(u-.5) = 2.
        self.invoke("stop", *oscillator, doubles(1, .5, 2), states)
        self.close(states, [0, 0, 0, .75, .75, .75])

    def test_load(self):
        x = doubles(0,0,0, 1,0,0, 1,1,0, 0,1,0)
        f = output(16)
        self.invoke("load", x, indices(0,1,2,3), doubles(0,12,0,0,0,0,0), f)
        self.close(f, [1,.5,.5,0] + [0,0,-3] * 4)

    def test_neo(self):
        y = output(91)
        self.invoke("neo", doubles(100,.25, 0,-1,0, 1,0,0, 0,0,1), y)
        self.close(y[:10], [0] * 10)
        self.invoke("neo", doubles(100,.25, -1,0,0, 0,1,0, 0,0,1), y, expected=0)

    def test_relax(self):
        y = output(3)
        self.invoke("relax", doubles(2,3,1), doubles(0,1,2), doubles(0,1,1), y)
        decay = math.exp(-1)
        self.close(y, [0, 2 + 3*(1-decay), 2 + 3*(1-decay)*decay])

    def test_ortho(self):
        props = doubles(100, 200, 300, 0, 0, 0, 20, 25, 30, 1,0,0,0,1,0,0,0,1)
        y = output(42)
        self.invoke("ortho", props, doubles(.01,0,0,0,0,.01), y)
        self.close(y[:6], [1,0,0,0,0,.30])

    def test_cycle(self):
        y = output(6)
        self.invoke("cycle", doubles(100,1,0,0), doubles(.02,.01), y)
        self.close(y, [1,.01,.01, 0,.01,.01])


if __name__ == "__main__":
    unittest.main(verbosity=2)
