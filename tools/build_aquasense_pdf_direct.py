from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from build_aquasense_pdf import (
    ASSET_DIR,
    OUT_DIR,
    save_data_flow_image,
    save_overview_image,
    save_sensor_image,
    save_uses_image,
)


PDF_PATH = OUT_DIR / "AquaSense_Fish_Farming_Device_Report.pdf"


def p(text, style):
    return Paragraph(text, style)


def bullets(items, styles):
    return ListFlowable(
        [ListItem(Paragraph(item, styles["Body"]), leftIndent=12) for item in items],
        bulletType="bullet",
        start="circle",
        leftIndent=18,
        bulletFontSize=8,
        spaceAfter=8,
    )


def table(data, col_widths, header=True):
    rows = [[Paragraph(str(cell), STYLE["TableHeader" if header and r == 0 else "TableCell"]) for cell in row] for r, row in enumerate(data)]
    t = Table(rows, colWidths=col_widths, repeatRows=1 if header else 0, hAlign="CENTER")
    t.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.7, colors.HexColor("#b8c8c2")),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d9e4df")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF5") if header else colors.white),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return t


def formula_block(label, formula, note):
    data = [
        [Paragraph(label, STYLE["FormulaTitle"])],
        [Preformatted(formula, STYLE["Formula"])],
        [Paragraph(note, STYLE["Small"])],
    ]
    t = Table(data, colWidths=[6.55 * inch], hAlign="CENTER")
    t.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#c9d8d2")),
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F7FAF9")),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return KeepTogether([t, Spacer(1, 8)])


def img(name, width=6.65):
    return Image(str(ASSET_DIR / name), width=width * inch, height=(width * inch) * 0.557 if name == "overview.png" else None)


def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor("#d9e4df"))
    canvas.line(0.85 * inch, 0.52 * inch, 7.65 * inch, 0.52 * inch)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#54645f"))
    canvas.drawString(0.85 * inch, 0.35 * inch, "AquaSense fish farming device report")
    canvas.drawRightString(7.65 * inch, 0.35 * inch, f"Page {doc.page}")
    canvas.restoreState()


def build_pdf():
    for maker in [save_overview_image, save_sensor_image, save_data_flow_image, save_uses_image]:
        maker()

    doc = SimpleDocTemplate(
        str(PDF_PATH),
        pagesize=letter,
        rightMargin=0.78 * inch,
        leftMargin=0.78 * inch,
        topMargin=0.72 * inch,
        bottomMargin=0.72 * inch,
        title="AquaSense Fish Farming Device Report",
    )

    story = []
    story += [
        Paragraph("AquaSense Fish Farming Device", STYLE["Title"]),
        Paragraph("Working principle, sensor choices, calculations, and final use in pond management", STYLE["Subtitle"]),
        Spacer(1, 12),
        Image(str(ASSET_DIR / "overview.png"), width=6.65 * inch, height=3.70 * inch),
        Paragraph("Example concept: a waterproof ESP32-based unit measures pond water and sends readings to the AquaSense dashboard.", STYLE["Caption"]),
        Spacer(1, 10),
    ]

    story += [
        Paragraph("1. Device Working Principle", STYLE["H1"]),
        Paragraph(
            "The device is a small pond or tank monitoring unit for fish farming. Sensors touch or view the water, the ESP32 reads their signals, the firmware calculates useful water-quality values, and the result is uploaded over Wi-Fi to a web dashboard. GPS is not used in this version. Instead, the pond identity can be selected in the app, saved as a device_id, or written in the farmer's farm records.",
            STYLE["Body"],
        ),
        bullets(
            [
                "Collect several sensor samples instead of trusting a single noisy reading.",
                "Convert raw electrical signals into values such as deg C, ppm, and chlorophyll/algae percent index.",
                "Compare each value with safe operating ranges for the selected fish species.",
                "Show trend graphs and alert the farmer when water quality starts moving toward a risky condition.",
            ],
            STYLE,
        ),
        Image(str(ASSET_DIR / "data_flow.png"), width=6.65 * inch, height=3.42 * inch),
        PageBreak(),
        Paragraph("2. Sensors Used and Why", STYLE["H1"]),
        Image(str(ASSET_DIR / "sensors.png"), width=6.65 * inch, height=3.90 * inch),
        Spacer(1, 8),
    ]

    sensor_rows = [
        ["Sensor", "What it measures", "How it helps"],
        ["TCS34725 RGB color sensor", "Red, green, blue, and clear reflected light", "Estimates a chlorophyll/algae index. Algae often changes green reflection from water."],
        ["DS18B20 waterproof temperature sensor", "Water temperature in deg C", "Fish comfort, feeding behavior, disease risk, and TDS compensation all depend on temperature."],
        ["Analog TDS sensor", "Electrical signal related to dissolved solids", "Tracks mineral load, salinity trend, waste buildup, and water exchange requirement."],
    ]
    story.append(table(sensor_rows, [1.55 * inch, 1.8 * inch, 3.2 * inch]))

    story += [
        PageBreak(),
        Paragraph("3. How Each Sensor Helps the Farmer", STYLE["H1"]),
        bullets(
            [
                "RGB/chlorophyll trend warns about algae bloom before it becomes severe.",
                "Temperature helps decide feeding rate and shows heat or cold stress risk.",
                "TDS shows whether dissolved material is increasing and whether water exchange may be needed.",
            ],
            STYLE,
        ),
        Paragraph("4. Calculations and Formulas", STYLE["H1"]),
        Paragraph("The prototype should be calibrated with local pond samples. The formulas below are practical starting points for a student prototype, not a replacement for laboratory testing.", STYLE["Body"]),
        formula_block("ADC voltage from ESP32 raw value", "voltage = raw_adc * 3.3 / 4095", "ESP32 uses a 12-bit ADC, so raw_adc ranges from 0 to 4095 when the reference is treated as 3.3 V."),
        formula_block("Temperature compensation for TDS", "coefficient = 1 + 0.02 * (temperature_C - 25)\ncomp_voltage = voltage / coefficient", "TDS readings change with temperature. The common compensation reference is 25 deg C."),
        formula_block("TDS estimate in ppm", "tds_ppm = (133.42*V^3 - 255.86*V^2 + 857.39*V) * 0.5 * calibration_factor", "Here V is the compensated voltage. The calibration_factor is adjusted using a known TDS solution."),
        formula_block("RGB reflection percentage", "red_pct = red / clear * 100\ngreen_pct = green / clear * 100\nblue_pct = blue / clear * 100", "The clear channel reduces the effect of overall brightness changes."),
        formula_block("Prototype chlorophyll/algae index", "chlorophyll_index_pct = green_pct - ((red_pct + blue_pct) / 2)", "Clamp the result between 0 and 100. For scientific chlorophyll-a, calibrate this index against known samples."),
        formula_block("Simple water quality score", "score = 100 - weighted_penalty(temp, TDS, chlorophyll)", "Each value gets a penalty when it moves outside the farmer's safe range. The farmer can tune the weights for the fish species and pond type."),
    ]

    decision_rows = [
        ["Condition", "Suggested farmer action"],
        ["High chlorophyll index", "Watch for algae bloom, reduce excess feed, and prepare partial water exchange if trend continues."],
        ["High TDS", "Inspect feed waste, sludge, inlet water, and consider water exchange."],
        ["High temperature", "Avoid overfeeding, add shade where possible, and monitor the pond more frequently."],
        ["Low temperature", "Reduce feeding rate if fish activity drops and avoid sudden handling stress."],
        ["Sudden reading change", "Clean the probe, recheck the reading, and compare with a manual sample before acting."],
    ]
    story += [
        Paragraph("5. Example Decision Rules", STYLE["H1"]),
        table(decision_rows, [1.85 * inch, 4.7 * inch]),
        Spacer(1, 12),
        PageBreak(),
        Paragraph("6. Final Uses in Fish Farming", STYLE["H1"]),
        Image(str(ASSET_DIR / "uses.png"), width=6.65 * inch, height=3.61 * inch),
        bullets(
            [
                "Continuous pond health monitoring instead of only occasional manual testing.",
                "Earlier warning for algae bloom, temperature stress, dirty water, or abnormal dissolved solids.",
                "Better feed and aeration decisions, reducing cost and improving fish survival.",
                "Digital records for each pond so the farmer can compare water quality before and after treatments.",
                "Supports farm expansion because one dashboard can track multiple pond devices by device_id.",
            ],
            STYLE,
        ),
        PageBreak(),
    ]

    build_rows = [
        ["Area", "Recommendation"],
        ["Electronics", "Keep ESP32 and sensor boards dry inside a sealed box. Only waterproof probes should touch water."],
        ["Sampling", "Take 3-20 samples per sensor and average them. Avoid readings during strong splashing or probe movement."],
        ["Calibration", "Use a known TDS solution, thermometer comparison, and lab/test-kit chlorophyll references where possible."],
        ["Maintenance", "Clean probes regularly. Biofilm, algae, and mud will slowly change sensor readings."],
        ["No GPS", "Store pond name, farm section, and device_id in the database instead of measuring location."],
    ]
    story += [
        Paragraph("7. Practical Build Notes", STYLE["H1"]),
        table(build_rows, [1.45 * inch, 5.1 * inch]),
        Spacer(1, 12),
        Paragraph("8. Example Data Packet", STYLE["H1"]),
        formula_block(
            "JSON uploaded by the ESP32",
            '{ "device_id":"AQS-ESP32-001", "pond_id":"Pond-1",\n  "temperature_c":27.8, "tds_ppm":420,\n  "chlorophyll_percent":18.5 }',
            "This data is enough for dashboard charts, alerts, and daily farm records without using GPS.",
        ),
        Spacer(1, 12),
        Paragraph("Prepared for the AquaSense fish farming prototype", STYLE["Ending"]),
    ]

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    print(PDF_PATH)


base = getSampleStyleSheet()
STYLE = {
    "Title": ParagraphStyle("Title", parent=base["Title"], fontName="Helvetica-Bold", fontSize=27, leading=32, textColor=colors.HexColor("#16211f"), alignment=TA_CENTER, spaceAfter=5),
    "Subtitle": ParagraphStyle("Subtitle", parent=base["Normal"], fontName="Helvetica", fontSize=13, leading=17, textColor=colors.HexColor("#54645f"), alignment=TA_CENTER, spaceAfter=8),
    "H1": ParagraphStyle("H1", parent=base["Heading1"], fontName="Helvetica-Bold", fontSize=16, leading=20, textColor=colors.HexColor("#2E74B5"), spaceBefore=14, spaceAfter=8),
    "Body": ParagraphStyle("Body", parent=base["BodyText"], fontName="Helvetica", fontSize=10.7, leading=14.2, textColor=colors.HexColor("#16211f"), spaceAfter=7),
    "Small": ParagraphStyle("Small", parent=base["BodyText"], fontName="Helvetica", fontSize=9, leading=11.5, textColor=colors.HexColor("#54645f"), spaceAfter=0),
    "Caption": ParagraphStyle("Caption", parent=base["BodyText"], fontName="Helvetica-Oblique", fontSize=8.7, leading=11, textColor=colors.HexColor("#54645f"), alignment=TA_CENTER, spaceBefore=5, spaceAfter=6),
    "TableHeader": ParagraphStyle("TableHeader", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=8.8, leading=10.6, textColor=colors.HexColor("#16211f"), alignment=TA_CENTER),
    "TableCell": ParagraphStyle("TableCell", parent=base["BodyText"], fontName="Helvetica", fontSize=8.6, leading=10.5, textColor=colors.HexColor("#16211f")),
    "FormulaTitle": ParagraphStyle("FormulaTitle", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=9.8, leading=12, textColor=colors.HexColor("#0f625f"), spaceAfter=4),
    "Formula": ParagraphStyle("Formula", parent=base["Code"], fontName="Courier", fontSize=8.7, leading=11, textColor=colors.HexColor("#16211f")),
    "Ending": ParagraphStyle("Ending", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=colors.HexColor("#0f625f"), alignment=TA_CENTER),
}


if __name__ == "__main__":
    build_pdf()
