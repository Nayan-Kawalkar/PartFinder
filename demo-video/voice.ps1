# Makes one narration file per scene from script.json, in the Windows voice named there: powershell -File voice.ps1
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$script = Get-Content "$here\script.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$out = "$here\out\voice"; New-Item -ItemType Directory -Force $out | Out-Null
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-Op($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait() | Out-Null; $t.Result }
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -eq $script.voice } | Select-Object -First 1
if (-not $voice) { throw "Voice $($script.voice) is not installed" }
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer; $synth.Voice = $voice
foreach ($scene in $script.scenes) {
  $stream = Wait-Op ($synth.SynthesizeTextToStreamAsync($scene.say)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0)); $size = [uint32]$stream.Size
  Wait-Op ($reader.LoadAsync($size)) ([uint32]) | Out-Null
  $bytes = New-Object byte[] $size; $reader.ReadBytes($bytes)
  [IO.File]::WriteAllBytes("$out\$($scene.id).wav", $bytes)
  if ($scene.draft) {
    $stream = Wait-Op ($synth.SynthesizeTextToStreamAsync($scene.draft.say)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0)); $size = [uint32]$stream.Size
    Wait-Op ($reader.LoadAsync($size)) ([uint32]) | Out-Null
    $bytes = New-Object byte[] $size; $reader.ReadBytes($bytes)
    [IO.File]::WriteAllBytes("$out\$($scene.id)-draft.wav", $bytes)
  }
}
