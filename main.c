#ifndef _WIN32
#define _POSIX_C_SOURCE 200809L
#endif
#include "gfem.h"
#include <ctype.h>
#include <errno.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#else
#include <time.h>
#endif

static double milliseconds(void) {
#ifdef _WIN32
    LARGE_INTEGER ticks, hz;
    QueryPerformanceFrequency(&hz);
    QueryPerformanceCounter(&ticks);
    return 1000.0 * ticks.QuadPart / hz.QuadPart;
#else
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return 1000.0 * t.tv_sec + 1e-6 * t.tv_nsec;
#endif
}

/* Read whole tokens so truncation, embedded NULs and trailing junk fail. */
static FILE *input;
static char token[128];
static int next(void) {
    int c;
    size_t len = 0;
    do { c = fgetc(input); } while (isspace(c));
    if (c == EOF) return ferror(input) ? -1 : 0;
    while (c != EOF && !isspace(c)) {
        if (!c || len == sizeof token - 1) return -1;
        token[len++] = (char)c;
        c = fgetc(input);
    }
    token[len] = 0;
    return 1;
}

static int integer(const char *s, uint32_t limit, uint32_t *out) {
    if (!isdigit((unsigned char)*s)) return 0;
    char *end;
    errno = 0;
    unsigned long v = strtoul(s, &end, 10);
    if (errno || *end || v > limit) return 0;
    *out = (uint32_t)v;
    return 1;
}

static int number(double *out) {
    if (next() != 1) return 0;
    char *end;
    errno = 0;
    *out = strtod(token, &end);
    return !errno && !*end && isfinite(*out);
}

static _Noreturn void fail(const char *msg) {
    fprintf(stderr, "gfem: %s\n", msg);
    exit(EXIT_FAILURE);
}

/* Single case per process. Bound all live array allocations together. */
static void *array(uint64_t count, size_t bytes) {
    static size_t remaining = 1024u * 1024u * 1024u;
    if (count > remaining / bytes) fail("1 GiB array limit exceeded; check mesh numbering");
    remaining -= (size_t)count * bytes;
    void *ptr = calloc((size_t)count, bytes);
    if (!ptr) fail("allocation failed");
    return ptr;
}

int main(int argc, char **argv) {
    uint32_t nn, ne, repeats = 1;
    if (argc != 2 && !(argc == 4 && !strcmp(argv[2], "--benchmark") &&
                       integer(argv[3], 1000000, &repeats) && repeats))
        fail("usage: gfem FILE [--benchmark REPEAT]");

    input = fopen(argv[1], "rb");
    if (!input) { perror(argv[1]); return EXIT_FAILURE; }
    if (next()!=1) fail("missing GFEM header");
    /* Older native decks have a longer prefix. Validate the suffix exactly
       before reading the joint and incompatible-mode flags. */
    const char *tag = !strncmp(token,"GFEM",4) ? token+4 :
                      !strncmp(token,"FORGE",5) ? token+5 : "";
    if (strcmp(tag,"1") && strcmp(tag,"2") && strcmp(tag,"1I") && strcmp(tag,"2I"))
        fail("expected GFEM1 or GFEM2 header");
    const int joint = tag[0]=='2', enhanced=tag[1]=='I';
    if (next()!=1 || !integer(token, 1000000, &nn) || nn < 8 ||
        next()!=1 || !integer(token, 1000000, &ne) || !ne)
        fail("expected node_count cell_count (8+ nodes, 1+ cells, max 1000000 each)");

    const size_t n = 3*nn;
    double *x = array(n,sizeof *x), *p = array(4*ne,sizeof *p);
    uint32_t *h = array(8*ne,sizeof *h), *fix = array(n,sizeof *fix);
    double *d = array(n,sizeof *d), *f = array(n,sizeof *f);
    for (size_t i=0; i<n; ++i)
        if (!number(&x[i])) fail("invalid XYZ coordinate");

    size_t w = 0;
    for (size_t e=0; e<ne; ++e) {
        uint32_t lo = nn, hi = 0;
        for (size_t j=0; j<8; ++j) {
            uint32_t id;
            if (next()!=1 || !integer(token,nn-1,&id)) fail("invalid cell node index");
            for (size_t l=0; l<j; ++l)
                if (h[8*e+l]==id) fail("repeated node in cell");
            h[8*e+j] = id;
            if (id<lo) lo=id;
            if (id>hi) hi=id;
        }
        if (w<3*(1+hi-lo)) w=3*(1+hi-lo);
        for (size_t j=0; j<4; ++j)
            if (!number(&p[4*e+j])) fail("invalid cell data (E nu eigenstrain density)");
    }
    for (size_t i=0; i<n; ++i)
        if (next()!=1 || !integer(token,1,&fix[i]) || !number(&d[i]) || !number(&f[i]))
            fail("invalid DOF data (flag prescribed force)");
    double *a = NULL, *ground = NULL, *step = NULL;
    uint32_t *held = fix;
    if (joint) {
        for (size_t i=0; i<n; ++i)
            if (d[i]!=0) fail("GFEM2 requires zero prescribed displacements");
        a = array(7*nn,sizeof *a);
        ground = array(n+3,sizeof *ground);
        step = array(n,sizeof *step);
        held = array(n,sizeof *held);
        memcpy(held,fix,n*sizeof *held);
        for (size_t i=0; i<nn; ++i) {
            for (size_t j=0; j<7; ++j)
                if (!number(&a[7*i+j])) fail("invalid joint data (mode ex ey kr kt kz offset)");
            /* A bonded mount opposes all translations for the rigid mode test.
               Actual stiffness and contact are applied inside gfem_joint. */
            if (a[7*i]==1) held[3*i]=held[3*i+1]=held[3*i+2]=1;
        }
    }
    if (next()!=0 || fclose(input)) fail("trailing data or input error");

    const uint64_t band = (uint64_t)n*w;
    double *k = array(band,sizeof *k), *fac = array(band,sizeof *fac);
    double *b = array(n,sizeof *b), *u = array(n,sizeof *u), *r = array(n,sizeof *r);
    const size_t ng=(enhanced ? 425 : 200)*ne;
    double *g = array(ng,sizeof *g), *samples = array(64*ne+1,sizeof *samples);
    double unused_mass = 0;

    if (blood_thread_enter()!=0) fail("runtime initialization failed");
    if (atexit(blood_thread_leave)) { blood_thread_leave(); fail("runtime cleanup unavailable"); }
    if (gfem_mobility(x,n,h,8*ne,held,n)!=1) fail("unrestrained rigid body or invalid mesh connectivity");
    double start = milliseconds();
    int code = (enhanced ? gfem_build_i : gfem_build)(x,n,h,8*ne,p,4*ne,k,band,&unused_mass,0,b,n,g,ng);
    if (code==-2) fail("invalid or uncertified cell geometry");
    if (code!=1) fail("assembly failed; check material properties and scales");
    double assembled = milliseconds();
    if (!joint && gfem_prepare(k,band,fix,n,fac,band)!=1)
        fail("factorization failed; check constraints, connectivity and conditioning");
    double factored = milliseconds();
    for (uint32_t j=0; j<repeats; ++j) {
        if (joint) {
            code = gfem_joint(k,band,fix,n,b,n,f,n,a,7*nn,fac,band,step,n,u,n,ground,n+3);
            if (code==0) fail("invalid joint parameters or overlapping constraints");
            if (code==-4) fail("joint tangent factorization failed");
            if (code==-6) fail("joint iteration limit reached");
            if (code!=1) fail("joint solve failed");
        } else if (gfem_rhs(k,band,fac,band,fix,n,b,n,f,n,d,n,u,n)!=1) fail("solve failed");
        if ((enhanced ? gfem_sample_i : gfem_sample)(h,8*ne,p,4*ne,g,ng,u,n,r,n,samples,64*ne+1)!=1)
            fail("stress recovery failed");
    }
    double done = milliseconds();

    /* Compare independently recovered internal forces against applied loads.
       Include stiffness times displacement in the scale for imposed motion. */
    double residual=0, scale=0, umax=0, kmax=0;
    for (size_t i=0; i<n; ++i) {
        r[i] -= f[i];
        if (!isfinite(r[i])) fail("nonfinite force imbalance");
        umax=fmax(umax,fabs(u[i]));
        kmax=fmax(kmax,fabs(k[i*w]));
        if (!fix[i]) {
            double mount = joint ? ground[i] : 0;
            residual=fmax(residual,fabs(r[i]-mount));
            scale=fmax(scale,fmax(fabs(b[i]),fmax(fabs(f[i]),fabs(mount))));
            r[i]=mount;
        }
    }
    scale=fmax(scale,kmax*umax);
    fprintf(stderr,"nodes=%u cells=%u width=%zu energy=%.17g free_residual_inf=%.17g scale=%.17g\n",
            (unsigned)nn,(unsigned)ne,w,samples[64*ne],residual,scale);
    if (joint)
        fprintf(stderr,"joint_energy=%.17g iterations=%.0f active_nodes=%.0f\n",
                ground[n],ground[n+1],ground[n+2]);
    if (!isfinite(scale) || residual>1e-8*scale) fail("free residual exceeds tolerance");
    if (argc==4 && joint)
        fprintf(stderr,"assemble_ms=%.6f repeats=%u joint_solve_sample_mean_ms=%.6f\n",
                assembled-start,(unsigned)repeats,(done-factored)/repeats);
    else if (argc==4)
        fprintf(stderr,"assemble_ms=%.6f factor_ms=%.6f repeats=%u rhs_sample_mean_ms=%.6f\n",
                assembled-start,factored-assembled,(unsigned)repeats,(done-factored)/repeats);

    puts("node,ux,uy,uz,rx,ry,rz");
    for (size_t i=0; i<n; i+=3)
        printf("%zu,%.17g,%.17g,%.17g,%.17g,%.17g,%.17g\n",
               i/3,u[i],u[i+1],u[i+2],r[i],r[i+1],r[i+2]);
    if (fflush(stdout) || ferror(stdout)) fail("CSV write failed");
    return EXIT_SUCCESS;
}

