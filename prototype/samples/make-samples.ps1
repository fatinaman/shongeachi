# Draws two invented documents for trying the reader. Every name and number is made up.
Add-Type -AssemblyName System.Drawing

function New-Page($file, $width, $height, $rows) {
  $bitmap = New-Object System.Drawing.Bitmap($width, $height)
  $g = [System.Drawing.Graphics]::FromImage($bitmap)
  $g.Clear([System.Drawing.Color]::White)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  foreach ($row in $rows) {
    $x, $y, $size, $font, $value = $row
    $f = New-Object System.Drawing.Font($font, $size)
    $g.DrawString($value, $f, [System.Drawing.Brushes]::Black, $x, $y)
    $f.Dispose()
  }
  $g.Dispose()
  $bitmap.Save((Join-Path $PSScriptRoot $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
}

$print = "Arial"
$hand = "Segoe Print"

New-Page "sample-prescription.png" 1000 1300 @(
  @(60, 40, 28, $print, "Dr. S. Haider (SAMPLE)"),
  @(60, 90, 16, $print, "MBBS, FCPS (Medicine). Lakeview Chamber, Mirpur Road, Dhaka"),
  @(60, 125, 14, $print, "SAMPLE DOCUMENT - NOT A REAL PRESCRIPTION"),
  @(60, 175, 18, $print, "Patient: Mrs. Rokeya Rahman    Age: 70    Date: 03/12/2026"),
  @(60, 250, 40, $print, "Rx"),
  @(80, 340, 20, $hand, "1. Tab. Amlodipine 5 mg"),
  @(130, 390, 18, $hand, "1 + 0 + 0   - continue"),
  @(80, 460, 20, $hand, "2. Cap. Amoxicillin 500 mg"),
  @(130, 510, 18, $hand, "1 + 1 + 1   after meal  - 7 days"),
  @(80, 580, 20, $hand, "3. Tab. Pantoprazole 20 mg"),
  @(130, 630, 18, $hand, "1 + 0 + 1   before meal - 14 days"),
  @(60, 760, 22, $print, "Advice:"),
  @(80, 820, 18, $hand, "- Fasting blood sugar and HbA1c after 1 week"),
  @(80, 880, 18, $hand, "- Walk 20 minutes every morning"),
  @(80, 940, 18, $hand, "- Come for follow up after 2 weeks"),
  @(640, 1120, 22, $hand, "S. Haider")
)

New-Page "sample-receipt.png" 800 1000 @(
  @(180, 40, 28, $print, "Shapla Pharmacy (SAMPLE)"),
  @(220, 90, 15, $print, "Road 3, Mohammadpur, Dhaka"),
  @(60, 150, 16, $print, "Cash Memo No: SP-11482"),
  @(520, 150, 16, $print, "Date: 04/12/2026"),
  @(60, 210, 16, $print, "Item                                        Qty            Amount (Tk)"),
  @(60, 235, 16, $print, "-------------------------------------------------------------------------"),
  @(60, 280, 18, $print, "Amlodipine 5 mg"),
  @(430, 280, 18, $print, "30"),
  @(620, 280, 18, $print, "180"),
  @(60, 340, 18, $print, "Metformin 500 mg"),
  @(430, 340, 18, $print, "60"),
  @(620, 340, 18, $print, "270"),
  @(60, 400, 18, $print, "Pantoprazole 20 mg"),
  @(430, 400, 18, $print, "28"),
  @(620, 400, 18, $print, "196"),
  @(60, 460, 18, $print, "Blood sugar strips"),
  @(430, 460, 18, $print, "50"),
  @(620, 460, 18, $print, "1450"),
  @(60, 520, 16, $print, "-------------------------------------------------------------------------"),
  @(430, 570, 18, $print, "Subtotal"),
  @(620, 570, 18, $print, "2096"),
  @(430, 620, 18, $print, "Discount"),
  @(620, 620, 18, $print, "-96"),
  @(430, 690, 24, $print, "PAID"),
  @(620, 690, 24, $print, "2000"),
  @(180, 800, 14, $print, "SAMPLE DOCUMENT - NOT A REAL RECEIPT")
)
Write-Output "Done"
