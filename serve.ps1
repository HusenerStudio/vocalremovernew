param(
  [int]$Port = 8000,
  [string]$Root = "."
)

Add-Type -AssemblyName System.Net.HttpListener
$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "Static server running at $prefix serving '$Root'"

function Get-ContentType($path) {
  switch ([System.IO.Path]::GetExtension($path).ToLower()) {
    ".html" { return "text/html" }
    ".js"   { return "application/javascript" }
    ".css"  { return "text/css" }
    ".json" { return "application/json" }
    ".svg"  { return "image/svg+xml" }
    ".png"  { return "image/png" }
    ".jpg"  { return "image/jpeg" }
    ".jpeg" { return "image/jpeg" }
    ".ico"  { return "image/x-icon" }
    ".wav"  { return "audio/wav" }
    ".mp3"  { return "audio/mpeg" }
    ".ogg"  { return "audio/ogg" }
    default  { return "application/octet-stream" }
  }
}

while ($listener.IsListening) {
  try {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $relativePath = $request.Url.AbsolutePath.TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($relativePath)) { $relativePath = 'index.html' }
    $safePath = $relativePath -replace '/', [System.IO.Path]::DirectorySeparatorChar
    $fullPath = [System.IO.Path]::Combine((Resolve-Path $Root), $safePath)

    if (-not $fullPath.StartsWith((Resolve-Path $Root))) {
      $response.StatusCode = 403
      $response.Close()
      continue
    }

    if (Test-Path $fullPath -PathType Container) {
      $fullPath = [System.IO.Path]::Combine($fullPath, 'index.html')
    }

    if (Test-Path $fullPath -PathType Leaf) {
      $bytes = [System.IO.File]::ReadAllBytes($fullPath)
      $response.ContentType = Get-ContentType $fullPath
      $response.ContentLength64 = $bytes.Length
      $response.OutputStream.Write($bytes, 0, $bytes.Length)
      $response.OutputStream.Close()
    } else {
      $response.StatusCode = 404
      $response.OutputStream.Close()
    }
  } catch {
    Write-Host $_.Exception.Message
  }
}