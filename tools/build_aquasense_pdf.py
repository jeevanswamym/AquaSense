from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "docs" / "generated"
ASSET_DIR = OUT_DIR / "aquasense_pdf_assets"
DOCX_PATH = OUT_DIR / "AquaSense_Fish_Farming_Device_Report.docx"

ASSET_DIR.mkdir(parents=True, exist_ok=True)

COLORS = {
    "ink": "16211f",
    "muted": "54645f",
    "blue": "2477a8",
    "teal": "0f8f8c",
    "green": "6a9f2a",
    "orange": "c87916",
    "light": "eef6f3",
    "panel": "f7faf9",
    "grid": "d9e4df",
}


def font(size, bold=False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial Bold.ttf" if bold else "/Library/Fonts/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size=size)
        except Exception:
            pass
    return ImageFont.load_default()


def draw_round_rect(draw, xy, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def save_overview_image():
    img = Image.new("RGB", (1400, 780), "#e9f4f2")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 470, 1400, 780), fill="#7cc2d3")
    d.rectangle((0, 620, 1400, 780), fill="#3b9fb4")
    d.polygon([(0, 470), (1400, 410), (1400, 470)], fill="#cfe9db")
    d.rectangle((0, 545, 1400, 558), fill="#bce0e6")

    d.text((58, 54), "AquaSense pond monitoring device", font=font(46, True), fill="#" + COLORS["ink"])
    d.text((62, 115), "Floating ESP32 unit samples water, estimates chlorophyll, and sends results to the dashboard.", font=font(25), fill="#" + COLORS["muted"])

    draw_round_rect(d, (510, 245, 895, 445), 30, "#ffffff", "#176d6c", 5)
    d.text((625, 290), "ESP32", font=font(42, True), fill="#10211d")
    d.text((585, 350), "Wi-Fi upload", font=font(26), fill="#54645f")
    d.line((705, 445, 705, 590), fill="#10211d", width=8)

    d.ellipse((485, 575, 925, 675), fill="#ffffff", outline="#176d6c", width=5)
    d.text((590, 610), "Floating mount", font=font(29, True), fill="#10211d")

    probes = [
        ((410, 600, 465, 730), "Temp"),
        ((650, 600, 705, 735), "TDS"),
        ((890, 600, 945, 735), "RGB"),
    ]
    for box, label in probes:
        d.rounded_rectangle(box, radius=18, fill="#fdfdfd", outline="#2477a8", width=4)
        d.text((box[0] - 22, box[3] - 165), label, font=font(22, True), fill="#16211f")

    d.arc((1120, 140, 1290, 310), start=210, end=330, fill="#2477a8", width=6)
    d.arc((1080, 100, 1330, 350), start=210, end=330, fill="#2477a8", width=6)
    d.text((1085, 355), "Cloud dashboard", font=font(29, True), fill="#10211d")
    d.line((895, 340, 1100, 230), fill="#2477a8", width=6)
    img.save(ASSET_DIR / "overview.png")


def save_sensor_image():
    img = Image.new("RGB", (1400, 820), "#ffffff")
    d = ImageDraw.Draw(img)
    d.text((58, 44), "Sensors used in the device", font=font(44, True), fill="#" + COLORS["ink"])
    cards = [
        ("DS18B20", "Water temperature in deg C", "Corrects TDS and checks fish comfort", "#6a9f2a"),
        ("TDS probe", "Dissolved solids / conductivity signal", "Shows salinity/mineral and waste trend", "#c87916"),
        ("TCS34725 RGB", "Red, green, blue, clear reflection", "Estimates algae/chlorophyll trend", "#0f8f8c"),
    ]
    x_positions = [105, 520, 935]
    y = 230
    for idx, (title, signal, use, color) in enumerate(cards):
        x = x_positions[idx]
        draw_round_rect(d, (x, y, x + 360, y + 260), 18, "#f7faf9", color, 4)
        d.ellipse((x + 24, y + 28, x + 92, y + 96), fill=color)
        d.text((x + 112, y + 30), title, font=font(27, True), fill="#16211f")
        d.text((x + 30, y + 116), signal, font=font(22), fill="#30423d")
        d.text((x + 30, y + 165), use, font=font(21, True), fill="#30423d")
    d.text((100, 585), "Only three sensors are used: temperature, TDS, and RGB.", font=font(27, True), fill="#54645f")
    d.text((100, 635), "The pond can be selected in the app or saved as device_id, so location hardware is not required.", font=font(24), fill="#54645f")
    img.save(ASSET_DIR / "sensors.png")


def save_data_flow_image():
    img = Image.new("RGB", (1400, 720), "#eef6f3")
    d = ImageDraw.Draw(img)
    d.text((60, 45), "How one reading becomes a useful farm action", font=font(42, True), fill="#16211f")
    steps = [
        ("1. Sense", "RGB color,\ntemperature,\nTDS"),
        ("2. Clean", "Average samples,\nremove invalid values,\napply calibration"),
        ("3. Calculate", "Chlorophyll index,\nTDS ppm,\ntemperature status"),
        ("4. Upload", "ESP32 sends JSON\nthrough Wi-Fi to\ncloud database"),
        ("5. Act", "Dashboard alerts:\naerate, exchange\nwater, feed wisely"),
    ]
    for i, (title, body) in enumerate(steps):
        x = 70 + i * 260
        draw_round_rect(d, (x, 190, x + 220, 485), 22, "#ffffff", "#d9e4df", 3)
        d.text((x + 28, 225), title, font=font(28, True), fill="#0f625f")
        d.multiline_text((x + 28, 290), body, font=font(22), fill="#30423d", spacing=8)
        if i < len(steps) - 1:
            d.line((x + 220, 338, x + 255, 338), fill="#2477a8", width=7)
            d.polygon([(x + 255, 338), (x + 238, 327), (x + 238, 349)], fill="#2477a8")
    d.text((75, 585), "Each reading is useful alone, but trends over hours and days are more important for decisions.", font=font(28, True), fill="#16211f")
    img.save(ASSET_DIR / "data_flow.png")


def save_uses_image():
    img = Image.new("RGB", (1400, 760), "#ffffff")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, 1400, 760), fill="#f7faf9")
    d.text((62, 45), "Final uses in fish farming", font=font(44, True), fill="#16211f")
    uses = [
        ("Early algae warning", "Rising chlorophyll index means algae growth may be increasing."),
        ("Water exchange timing", "High TDS trend can indicate mineral or waste buildup."),
        ("Feeding control", "Bad water quality suggests reducing feed to avoid waste buildup."),
        ("Temperature care", "Temperature trend helps protect fish from heat or cold stress."),
        ("Record keeping", "Daily logs help compare ponds, seasons, and treatments."),
    ]
    for i, (title, body) in enumerate(uses):
        x = 80 + (i % 2) * 640
        y = 145 + (i // 2) * 170
        draw_round_rect(d, (x, y, x + 560, y + 125), 14, "#ffffff", "#d9e4df", 3)
        d.rectangle((x, y, x + 16, y + 125), fill=["#0f8f8c", "#6a9f2a", "#c87916", "#2477a8", "#8d4fb6", "#a64b2a"][i])
        d.text((x + 36, y + 22), title, font=font(26, True), fill="#16211f")
        d.text((x + 36, y + 66), body, font=font(20), fill="#465650")
    img.save(ASSET_DIR / "uses.png")


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, v in [("top", top), ("start", start), ("bottom", bottom), ("end", end)]:
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_width(table, widths):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for row in table.rows:
        for idx, width in enumerate(widths):
            row.cells[idx].width = Inches(width)
            set_cell_margins(row.cells[idx])
            row.cells[idx].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def add_table(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    set_table_width(table, widths)
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        set_cell_shading(hdr[i], "E8EEF5")
        p = hdr[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        r.bold = True
        r.font.color.rgb = RGBColor(22, 33, 31)
    for row in rows:
        cells = table.add_row().cells
        for i, text in enumerate(row):
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.add_run(text)
            if i == 0:
                p.runs[0].bold = True
    return table


def add_heading(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.add_run(item)


def add_formula(doc, label, formula, note):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Table Grid"
    set_table_width(table, [6.35])
    cell = table.cell(0, 0)
    set_cell_shading(cell, "F7FAF9")
    p = cell.paragraphs[0]
    r = p.add_run(label)
    r.bold = True
    r.font.color.rgb = RGBColor(15, 98, 95)
    p2 = cell.add_paragraph()
    r2 = p2.add_run(formula)
    r2.font.name = "Courier New"
    r2.font.size = Pt(10)
    p3 = cell.add_paragraph(note)
    p3.paragraph_format.space_after = Pt(0)


def style_document(doc):
    section = doc.sections[0]
    section.top_margin = Inches(0.75)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(0.85)
    section.right_margin = Inches(0.85)
    section.header_distance = Inches(0.4)
    section.footer_distance = Inches(0.4)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.25

    for name, size, color, before, after in [
        ("Heading 1", 16, "2E74B5", 18, 10),
        ("Heading 2", 13, "2E74B5", 14, 7),
        ("Heading 3", 12, "1F4D78", 10, 5),
    ]:
        st = styles[name]
        st.font.name = "Calibri"
        st.font.size = Pt(size)
        st.font.color.rgb = RGBColor.from_string(color)
        st.font.bold = True
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("AquaSense fish farming device report")


def build_doc():
    for maker in [save_overview_image, save_sensor_image, save_data_flow_image, save_uses_image]:
        maker()

    doc = Document()
    style_document(doc)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title.add_run("AquaSense Fish Farming Device")
    run.bold = True
    run.font.size = Pt(27)
    run.font.color.rgb = RGBColor(22, 33, 31)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = sub.add_run("Working principle, sensor choices, calculations, and final use in pond management")
    r.font.size = Pt(14)
    r.font.color.rgb = RGBColor(84, 100, 95)

    doc.add_picture(str(ASSET_DIR / "overview.png"), width=Inches(6.65))
    cap = doc.add_paragraph("Example concept: a waterproof ESP32-based unit measures pond water and sends readings to the AquaSense dashboard.")
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER

    add_heading(doc, "1. Device Working Principle", 1)
    doc.add_paragraph(
        "The device is a small pond or tank monitoring unit for fish farming. "
        "Sensors touch or view the water, the ESP32 reads their signals, the firmware calculates useful water-quality values, "
        "and the result is uploaded over Wi-Fi to a web dashboard. GPS is not used in this version. Instead, the pond identity can be selected in the app, saved as a device_id, or written in the farmer's farm records."
    )
    add_bullets(doc, [
        "Collect several sensor samples instead of trusting a single noisy reading.",
        "Convert raw electrical signals into engineering values such as deg C, ppm, and chlorophyll/algae percent index.",
        "Compare each value with safe operating ranges for the selected fish species.",
        "Show trend graphs and alert the farmer when water quality starts moving toward a risky condition.",
    ])

    doc.add_picture(str(ASSET_DIR / "data_flow.png"), width=Inches(6.65))

    add_heading(doc, "2. Sensors Used and Why", 1)
    doc.add_picture(str(ASSET_DIR / "sensors.png"), width=Inches(6.65))
    rows = [
        ("TCS34725 RGB color sensor", "Red, green, blue, and clear reflected light", "Used to estimate a chlorophyll/algae index. Algae often changes the green reflection from water."),
        ("DS18B20 waterproof temperature sensor", "Water temperature in deg C", "Fish comfort, feeding behavior, disease risk, and TDS compensation all depend on temperature."),
        ("Analog TDS sensor", "Electrical signal related to dissolved solids", "Helps track mineral load, salinity trend, waste buildup, and water exchange requirement."),
    ]
    add_table(doc, ["Sensor", "What it measures", "How it helps"], rows, [1.75, 1.85, 2.75])

    add_heading(doc, "3. How Each Sensor Helps the Farmer", 1)
    add_bullets(doc, [
        "RGB/chlorophyll trend: warns about algae bloom before it becomes severe.",
        "Temperature: helps decide feeding rate and shows heat or cold stress risk.",
        "TDS: shows whether dissolved material is increasing and whether water exchange may be needed.",
    ])

    add_heading(doc, "4. Calculations and Formulas", 1)
    doc.add_paragraph("The prototype should be calibrated with local pond samples. The formulas below are practical starting points for a student prototype, not a replacement for laboratory testing.")
    add_formula(
        doc,
        "ADC voltage from ESP32 raw value",
        "voltage = raw_adc * 3.3 / 4095",
        "ESP32 uses a 12-bit ADC, so raw_adc ranges from 0 to 4095 when the reference is treated as 3.3 V."
    )
    add_formula(
        doc,
        "Temperature compensation for TDS",
        "coefficient = 1 + 0.02 * (temperature_C - 25)\ncomp_voltage = voltage / coefficient",
        "TDS readings change with temperature. The common compensation reference is 25 deg C."
    )
    add_formula(
        doc,
        "TDS estimate in ppm",
        "tds_ppm = (133.42*V^3 - 255.86*V^2 + 857.39*V) * 0.5 * calibration_factor",
        "Here V is the compensated voltage. The calibration_factor is adjusted using a known TDS solution."
    )
    add_formula(
        doc,
        "RGB reflection percentage",
        "red_pct = red / clear * 100\ngreen_pct = green / clear * 100\nblue_pct = blue / clear * 100",
        "The clear channel reduces the effect of overall brightness changes."
    )
    add_formula(
        doc,
        "Prototype chlorophyll/algae index",
        "chlorophyll_index_pct = green_pct - ((red_pct + blue_pct) / 2)",
        "Clamp the result between 0 and 100. For scientific chlorophyll-a, calibrate this index against known samples."
    )
    add_formula(
        doc,
        "Simple water quality score",
        "score = 100 - weighted_penalty(temp, TDS, chlorophyll)",
        "Each value gets a penalty when it moves outside the farmer's safe range. The farmer can tune the weights for the fish species and pond type."
    )

    add_heading(doc, "5. Example Decision Rules", 1)
    rows = [
        ("High chlorophyll index", "Watch for algae bloom, reduce excess feed, and prepare partial water exchange if trend continues."),
        ("High TDS", "Inspect feed waste, sludge, inlet water, and consider water exchange."),
        ("High temperature", "Avoid overfeeding, add shade where possible, and monitor the pond more frequently."),
        ("Low temperature", "Reduce feeding rate if fish activity drops and avoid sudden handling stress."),
        ("Sudden reading change", "Clean the probe, recheck the reading, and compare with a manual sample before acting."),
    ]
    add_table(doc, ["Condition", "Suggested farmer action"], rows, [2.0, 4.35])

    add_heading(doc, "6. Final Uses in Fish Farming", 1)
    doc.add_picture(str(ASSET_DIR / "uses.png"), width=Inches(6.65))
    add_bullets(doc, [
        "Continuous pond health monitoring instead of only occasional manual testing.",
        "Earlier warning for algae bloom, temperature stress, dirty water, or abnormal dissolved solids.",
        "Better feed and aeration decisions, reducing cost and improving fish survival.",
        "Digital records for each pond so the farmer can compare water quality before and after treatments.",
        "Supports farm expansion because one dashboard can track multiple pond devices by device_id.",
    ])

    add_heading(doc, "7. Practical Build Notes", 1)
    rows = [
        ("Electronics", "Keep ESP32 and sensor boards dry inside a sealed box. Only waterproof probes should touch water."),
        ("Sampling", "Take 3-20 samples per sensor and average them. Avoid readings during strong splashing or probe movement."),
        ("Calibration", "Use a known TDS solution, thermometer comparison, and lab/test-kit chlorophyll references where possible."),
        ("Maintenance", "Clean probes regularly. Biofilm, algae, and mud will slowly change sensor readings."),
        ("No GPS", "Store pond name, farm section, and device_id in the database instead of measuring location."),
    ]
    add_table(doc, ["Area", "Recommendation"], rows, [1.5, 4.85])

    add_heading(doc, "8. Example Data Packet", 1)
    add_formula(
        doc,
        "JSON uploaded by the ESP32",
        '{ "device_id":"AQS-ESP32-001", "pond_id":"Pond-1", "temperature_c":27.8, "tds_ppm":420, "chlorophyll_percent":18.5 }',
        "This data is enough for dashboard charts, alerts, and daily farm records without using GPS."
    )

    doc.add_paragraph()
    end = doc.add_paragraph()
    end.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = end.add_run("Prepared for the AquaSense fish farming prototype")
    r.bold = True
    r.font.color.rgb = RGBColor(15, 98, 95)

    doc.save(DOCX_PATH)
    return DOCX_PATH


if __name__ == "__main__":
    print(build_doc())
