"""Build a Windows x64 Blood cdylib using LLVM-MinGW UCRT and no MSVC SDK.

python build.py PACKAGE_DIR OUTPUT.dll [--mingw LLVM_MINGW_ROOT] [--blood BLOOD_EXE]
Emits the C header and import library beside OUTPUT.dll. Tested with Blood
0.0.28 and llvm-mingw-20261215-ucrt-x86_64 on Windows. Outside the development
tree specify both tools explicitly, or put blood.exe and clang.exe on PATH.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--mingw", type=Path)
    parser.add_argument("--blood", type=Path)
    args = parser.parse_args()
    out = args.output.resolve()
    if out.suffix.lower() != ".dll":
        parser.error("Output must end in .dll")
    local = Path(__file__).resolve().parent
    dev = local.parent.parent if local.name == "native_link" else local
    blood = args.blood or dev / "tool/bin/blood.exe"
    if not args.blood and not blood.exists():
        blood = Path(shutil.which("blood.exe") or "blood.exe")
    root = args.mingw or next(dev.glob("llvm-mingw-*-ucrt-x86_64"), None)
    if not root:
        root = Path(shutil.which("clang.exe") or "bin/clang.exe").resolve().parent.parent
    lib = root.resolve() / "x86_64-w64-mingw32/lib"
    clang = root.resolve() / "bin/clang.exe"
    if not (blood.is_file() and clang.is_file() and (lib / "dllcrt2.o").is_file()):
        parser.error("Supply --blood PATH_TO_BLOOD_EXE and --mingw LLVM_MINGW_ROOT")
    out.parent.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, BLOOD_CPU="generic", PATH=str(clang.parent) + os.pathsep + os.environ["PATH"])
    env.pop("LINK", None)
    builtins = subprocess.check_output([clang, "--print-libgcc-file-name"], env=env, text=True).strip()
    with tempfile.TemporaryDirectory(dir=out.parent) as folder:
        tmp = Path(folder)
        for name in "kernel32 bcrypt synchronization ws2_32 msvcrt ucrt".split():
            shutil.copyfile(lib / f"lib{name}.a", tmp / f"{name}.lib")
        # Blood also passes these names explicitly. MinGW provides their
        # functionality in the actual libraries linked below.
        for name in "legacy_stdio_definitions vcruntime oldnames".split():
            (tmp / f"{name}.lib").write_bytes(b"!<arch>\n")
        # COFF's floating-point usage marker. The stack probe is supplied
        # by compiler-rt, with its MinGW x86-64 spelling.
        marker = tmp / "float.o"
        subprocess.run([clang, "-x", "c", "-c", "-", "-o", marker], env=env,
                       input=b"int _fltused = 0x9875;\n", check=True)
        env["LINK"] = subprocess.list2cmdline([
            "/lldmingw", "/nodefaultlib", "/entry:DllMainCRTStartup",
            "/alternatename:__chkstk=___chkstk_ms", f"/libpath:{lib}", f"/libpath:{tmp}",
            lib / "dllcrt2.o", lib / "crtbegin.o", marker, builtins, "libmingw32.a",
            "libmoldname.a", "libmingwex.a", "libmsvcrt.a", "libadvapi32.a",
            "libshell32.a", "libuser32.a", "libkernel32.a", lib / "crtend.o",
        ])
        subprocess.run([blood.resolve(), "--db", os.path.relpath(tmp / "cache", args.package), "build", "--release",
                        "--emit", "cdylib", "--emit-header", os.path.relpath(out.with_suffix(".h"), args.package),
                        "-o", os.path.relpath(out, args.package)], cwd=args.package.resolve(), env=env, check=True)


if __name__ == "__main__":
    main()
