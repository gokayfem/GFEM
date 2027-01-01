# Run from x64 Developer PowerShell with LLVM Clang, the MSVC SDK, Blood
# 0.0.28 and Node on PATH. Alternatively specify an LLVM-MinGW UCRT root
# and Python 3. The optional WASI SDK supplies Clang and wasm-ld.
# -WasmOnly rebuilds gfem.wasm, its manifest and the web bundle.
param(
    [string]$Blood = 'blood.exe',
    [string]$Mingw,
    [string]$WasiSdk,
    [string]$Python = 'python.exe',
    [switch]$WasmOnly
)
$ErrorActionPreference = 'Stop'
function Invoke-GFEMTool($program) {
    & $program @args
    if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE" }
}

$Blood = (Get-Command -CommandType Application $Blood).Source
if ($Mingw) {
    $Mingw = (Resolve-Path -LiteralPath $Mingw).Path
    $Python = (Get-Command -CommandType Application $Python).Source
}
if ($WasiSdk) { $WasiSdk = (Resolve-Path -LiteralPath $WasiSdk).Path }
$oldCc = $env:BLOOD_CC
$oldPath, $oldCpu, $oldLd = $env:PATH, $env:BLOOD_CPU, $env:BLOOD_WASM_LD
Push-Location -LiteralPath $PSScriptRoot
try {
    $env:BLOOD_CPU = 'generic'
    if ($Mingw) {
        $env:PATH = "$Mingw\bin;$oldPath"
        $env:BLOOD_CC = "$Mingw\bin\clang.exe"
    }
    if ($WasiSdk) {
        $env:BLOOD_WASM_LD = (Resolve-Path -LiteralPath "$WasiSdk\bin\wasm-ld.exe").Path
    }

    if (!$WasmOnly) {
        if ($Mingw) {
            Invoke-GFEMTool $Python windows.py . gfem.dll --blood $Blood --mingw $Mingw
        } else {
            Invoke-GFEMTool $Blood --db .gfem-cache build --release --emit cdylib --emit-header gfem.h -o gfem.dll
        }
        Invoke-GFEMTool clang.exe -std=c11 -O2 main.c gfem.lib -o gfem.exe
    }
    $env:PATH = $oldPath
    $env:BLOOD_CC = $oldCc
    if ($WasiSdk) {
        $env:BLOOD_CC = (Resolve-Path -LiteralPath "$WasiSdk\bin\clang.exe").Path
    } elseif (!$oldLd) {
        $env:BLOOD_WASM_LD = (Get-Command -CommandType Application wasm-ld.exe).Source
    }
    Invoke-GFEMTool $Blood --db .gfem-cache build --target wasm32-unknown-unknown --release --opt 1 --emit cdylib -o gfem.wasm
    Invoke-GFEMTool node.exe wasm-manifest.js --write
    Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
    Invoke-GFEMTool node.exe scripts/build-web.js
    if (!$WasmOnly) { Invoke-GFEMTool node.exe tests/native/test-cli.js }
} finally {
    $env:PATH, $env:BLOOD_CPU, $env:BLOOD_WASM_LD = $oldPath, $oldCpu, $oldLd
    $env:BLOOD_CC = $oldCc
    Pop-Location
}

