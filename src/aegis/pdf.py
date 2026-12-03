
"""Utilities for generating application PDF reports."""

from html import escape
from io import BytesIO
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def crear_pdf(nombre_archivo, titulo="Reporte", descripcion="", contenido=None):
    """Create a PDF report and return its path.

    ``contenido`` accepts either a string (one paragraph per line) or an
    iterable of paragraph strings, so callers can supply application data.
    Errors are allowed to propagate for the calling view/service to handle.
    """
    ruta = Path(nombre_archivo)
    ruta.parent.mkdir(parents=True, exist_ok=True)

    estilos = getSampleStyleSheet()
    estilo_titulo = ParagraphStyle(
        "TituloReporte",
        parent=estilos["Title"],
        alignment=TA_CENTER,
        textColor=colors.HexColor("#17365D"),
        spaceAfter=12,
    )
    estilo_cuerpo = estilos["BodyText"]
    estilo_cuerpo.leading = 15

    elementos = [Paragraph(escape(str(titulo)), estilo_titulo)]
    if descripcion:
        elementos.extend(
            [Paragraph(escape(str(descripcion)), estilo_cuerpo), Spacer(1, 0.4 * cm)]
        )
    elementos.extend(
        [
            HRFlowable(width="100%", color=colors.HexColor("#17365D")),
            Spacer(1, 0.5 * cm),
        ]
    )

    lineas = contenido.splitlines() if isinstance(contenido, str) else (contenido or [])
    for linea in lineas:
        elementos.append(Paragraph(escape(str(linea)) or "&nbsp;", estilo_cuerpo))
        elementos.append(Spacer(1, 0.15 * cm))

    documento = SimpleDocTemplate(
        str(ruta),
        pagesize=A4,
        rightMargin=2 * cm,
        leftMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
        title=str(titulo),
    )
    documento.build(elementos)
    return str(ruta)


def crear_pdf_analisis(batch):
    """Render a complete analysis batch as a print-ready, in-memory PDF."""
    report = batch.get("report")
    if not isinstance(report, dict):
        raise TypeError("El lote no contiene un informe válido.")

    events = report.get("events", [])
    alerts = report.get("alerts", [])
    rejected = report.get("rejected", [])
    if not all(isinstance(value, list) for value in (events, alerts, rejected)):
        raise ValueError("El informe contiene secciones inválidas.")

    palette = {
        "ink": colors.HexColor("#183238"),
        "muted": colors.HexColor("#63777b"),
        "green": colors.HexColor("#236653"),
        "pale": colors.HexColor("#edf4f1"),
        "line": colors.HexColor("#dce5e2"),
        "red": colors.HexColor("#a33d32"),
    }
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "AegisReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=22,
        leading=27,
        alignment=TA_CENTER,
        textColor=palette["ink"],
        spaceAfter=8,
    )
    subtitle_style = ParagraphStyle(
        "AegisReportSubtitle",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        alignment=TA_CENTER,
        textColor=palette["muted"],
        spaceAfter=16,
    )
    section_style = ParagraphStyle(
        "AegisReportSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        textColor=palette["ink"],
        spaceBefore=12,
        spaceAfter=7,
        keepWithNext=True,
    )
    body_style = ParagraphStyle(
        "AegisReportBody",
        parent=styles["BodyText"],
        fontSize=8,
        leading=11,
        textColor=palette["ink"],
        splitLongWords=1,
    )
    muted_style = ParagraphStyle(
        "AegisReportMuted",
        parent=body_style,
        fontSize=7,
        leading=9,
        textColor=palette["muted"],
    )
    cell_style = ParagraphStyle(
        "AegisReportCell",
        parent=body_style,
        fontSize=7,
        leading=9,
    )
    header_style = ParagraphStyle(
        "AegisReportHeader",
        parent=cell_style,
        fontName="Helvetica-Bold",
        textColor=colors.white,
    )

    def paragraph(value, style=cell_style):
        text = escape(str(value)) or "—"
        return Paragraph(text.replace("\n", "<br/>"), style)

    processed_at = report.get("processed_at", "No disponible")
    source = report.get("source", "No especificada")
    batch_id = batch.get("batch_id", "No disponible")
    reviewed = set(batch.get("reviewed", []))
    story = [
        Paragraph("AEGIS", title_style),
        Paragraph("INFORME DE OBSERVABILIDAD Y REVISIÓN", subtitle_style),
        HRFlowable(width="100%", color=palette["green"], thickness=1.2),
        Spacer(1, 0.35 * cm),
        Paragraph(
            f"<b>Lote:</b> {escape(str(batch_id))} &nbsp;&nbsp; "
            f"<b>Fuente:</b> {escape(str(source))}<br/>"
            f"<b>Generado:</b> {escape(str(processed_at))}",
            body_style,
        ),
        Spacer(1, 0.35 * cm),
    ]

    metrics = [
        ("Recibidos", report.get("received", len(events))),
        ("Aceptados", len(events)),
        ("Alertas", len(alerts)),
        ("Rechazados", len(rejected)),
    ]
    metric_table = Table(
        [[paragraph(label, muted_style) for label, _ in metrics],
         [paragraph(value, title_style) for _, value in metrics]],
        colWidths=[4.4 * cm] * 4,
    )
    metric_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), palette["pale"]),
        ("BOX", (0, 0), (-1, -1), 0.5, palette["line"]),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, palette["line"]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.extend([
        metric_table,
        Spacer(1, 0.25 * cm),
        Paragraph(
            "Las alertas son señales para revisión humana; por sí solas no "
            "confirman actividad maliciosa ni ejecutan acciones automáticas.",
            muted_style,
        ),
        Paragraph("Resumen de alertas", section_style),
    ])

    alert_rows = [[
        paragraph("ESTADO", header_style),
        paragraph("HOST / REGLA", header_style),
        paragraph("EVENTOS", header_style),
        paragraph("DETALLE", header_style),
    ]]
    for alert in alerts:
        if not isinstance(alert, dict):
            continue
        alert_id = alert.get("alert_id", "")
        status = "Revisada" if alert_id in reviewed else "Pendiente"
        alert_rows.append([
            paragraph(status),
            paragraph(f"{alert.get('host', '—')} / {alert.get('rule_id', '—')}"),
            paragraph(alert.get("count", 0)),
            paragraph(alert.get("reason", "Sin descripción")),
        ])
    if len(alert_rows) == 1:
        alert_rows.append([paragraph("Sin alertas", body_style), "", "", ""])
    alert_table = Table(
        alert_rows,
        colWidths=[2.5 * cm, 4.1 * cm, 2.0 * cm, 9.0 * cm],
        repeatRows=1,
        hAlign="LEFT",
    )
    alert_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), palette["green"]),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, palette["pale"]]),
        ("GRID", (0, 0), (-1, -1), 0.35, palette["line"]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.extend([
        alert_table,
        Paragraph("Eventos aceptados", section_style),
    ])

    event_rows = [[
        paragraph("FECHA / HORA", header_style),
        paragraph("ID DEL EVENTO", header_style),
        paragraph("HOST", header_style),
        paragraph("ACCIÓN", header_style),
        paragraph("FUENTE", header_style),
    ]]
    for event in events:
        if not isinstance(event, dict):
            continue
        payload = event.get("payload")
        action = payload.get("action", event.get("category", "—")) if isinstance(payload, dict) else event.get("category", "—")
        event_rows.append([
            paragraph(event.get("timestamp", "—")),
            paragraph(event.get("event_id", "—")),
            paragraph(event.get("host", "—")),
            paragraph(action),
            paragraph(event.get("source", "—")),
        ])
    if len(event_rows) == 1:
        event_rows.append([paragraph("Sin eventos", body_style), "", "", "", ""])
    event_table = Table(
        event_rows,
        colWidths=[3.3 * cm, 4.0 * cm, 3.0 * cm, 2.7 * cm, 4.6 * cm],
        repeatRows=1,
        hAlign="LEFT",
    )
    event_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), palette["green"]),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, palette["pale"]]),
        ("GRID", (0, 0), (-1, -1), 0.35, palette["line"]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(event_table)

    if rejected:
        story.append(Paragraph("Registros rechazados", section_style))
        rejected_rows = [[
            paragraph("ÍNDICE", header_style),
            paragraph("MOTIVO", header_style),
        ]]
        for item in rejected:
            if isinstance(item, dict):
                rejected_rows.append([
                    paragraph(item.get("index", "—")),
                    paragraph(item.get("reason", "Sin detalle")),
                ])
        rejected_table = Table(
            rejected_rows,
            colWidths=[2.5 * cm, 15.1 * cm],
            repeatRows=1,
            hAlign="LEFT",
        )
        rejected_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), palette["red"]),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, palette["pale"]]),
            ("GRID", (0, 0), (-1, -1), 0.35, palette["line"]),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(rejected_table)

    def decorate_page(canvas, document):
        canvas.saveState()
        page_width, _ = A4
        canvas.setStrokeColor(palette["line"])
        canvas.line(document.leftMargin, 1.25 * cm, page_width - document.rightMargin, 1.25 * cm)
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(palette["muted"])
        canvas.drawString(document.leftMargin, 0.85 * cm, "AEGIS · Informe local · Uso interno")
        canvas.drawRightString(
            page_width - document.rightMargin,
            0.85 * cm,
            f"Página {canvas.getPageNumber()}",
        )
        canvas.restoreState()

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=1.5 * cm,
        leftMargin=1.5 * cm,
        topMargin=1.5 * cm,
        bottomMargin=1.7 * cm,
        title=f"AEGIS - Informe de observabilidad - Lote {batch_id}",
        author="AEGIS",
        subject="Resumen de alertas y eventos para revisión humana",
    )
    document.build(story, onFirstPage=decorate_page, onLaterPages=decorate_page)
    return buffer.getvalue()


if __name__ == "__main__":
    archivo = crear_pdf(
        "ejemplo.pdf",
        titulo="Ejemplo de reporte",
        descripcion="PDF generado con ReportLab.",
        contenido=[
            "ReportLab permite crear documentos PDF desde Python.",
            "Los datos del reporte pueden proporcionarse desde la aplicación.",
        ],
    )
    print(f"PDF creado correctamente: {archivo}")
