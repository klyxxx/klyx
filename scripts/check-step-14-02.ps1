$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$target = Join-Path $root "app\signup\page.tsx"
if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
    throw "14.02 : signup/page.tsx introuvable."
}

$text = [System.IO.File]::ReadAllText($target)

$signals = @(
    "KLYX_SIGNUP_UNIVERSAL_14_02",
    "universalAccountDescription",
    'account_type: "client"',
    "Legacy schema compatibility only",
    "supabase.auth.signUp",
    "/onboarding",
    'action="signup"',
    't("createAccount")'
)
foreach ($signal in $signals) {
    if (-not $text.Contains($signal)) { throw "14.02 : signal manquant : $signal" }
}

$forbidden = @("setAccountType", 'params.get("type")', "Créer mon espace prestataire", "Créer mon compte client")
foreach ($signal in $forbidden) {
    if ($text.Contains($signal)) { throw "14.02 : ancien choix marketplace encore visible : $signal" }
}

Write-Host "KLYX 14.02 UNIVERSAL SIGNUP CONTRACT OK"
