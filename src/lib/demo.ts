import { PDFDocument, StandardFonts as F, rgb } from "pdf-lib";
export async function demo(revised: boolean) {
  const doc = await PDFDocument.create();
  const [regular, bold, serif, title] = await Promise.all(
    [F.Helvetica, F.HelveticaBold, F.TimesRoman, F.TimesRomanBold].map((f) =>
      doc.embedFont(f),
    ),
  );
  const navy = rgb(0.09, 0.16, 0.23),
    accent = rgb(0.03, 0.42, 0.37),
    muted = rgb(0.33, 0.4, 0.46),
    line = rgb(0.77, 0.81, 0.83);
  for (let i = 1; i <= 4; i++) {
    const page = doc.addPage([600, 800]);
    const text = (
      s: string,
      x: number,
      y: number,
      size = 12,
      font = serif,
      color = navy,
    ) => page.drawText(s, { x, y: 800 - y, size, font, color });
    const rule = (y: number, color = line, thickness = 0.7) =>
      page.drawLine({
        start: { x: 48, y: 800 - y },
        end: { x: 552, y: 800 - y },
        thickness,
        color,
      });
    const section = (y: number, s: string) => text(s, 48, y, 15, title);
    const para = (y: number, s: string) => {
      let row = "";
      for (const word of s.split(" ")) {
        if (serif.widthOfTextAtSize(row + word, 12.5) > 502) {
          text(row.trim(), 48, y, 12.5);
          y += 19;
          row = "";
        }
        row += word + " ";
      }
      text(row.trim(), 48, y, 12.5);
    };
    page.drawSvgPath("M0 22 L12 0 L17 9 L10 22 Z M14 22 L21 9 L28 22 Z", {
      x: 48,
      y: 766,
      color: accent,
    });
    text("MERIDIAN", 84, 52, 15, bold);
    text("LEGAL   /   COMMERCIAL", 432, 50, 9, bold, muted);
    rule(69, navy, 1.3);
    text(
      [
        "Service Agreement",
        "Scope of Services",
        "General Conditions",
        "Execution",
      ][i - 1],
      48,
      118,
      32,
      title,
    );
    text("Agreement No.  MSA-2026-014", 49, 143, 10, regular, muted);
    text("Effective Date:  March 1, 2026", 415, 143, 10, regular, muted);
    rule(162);
    if (i === 1) {
      para(
        191,
        "This Service Agreement (the “Agreement”) is entered into by and between Meridian Advisory Ltd. (the “Provider”) and Oakfield Studio Inc. (the “Client”). The parties agree to the following terms.",
      );
      section(253, "1.   Fees and Payment Terms");
      page.drawRectangle({
        x: 48,
        y: 800 - 299,
        width: 504,
        height: 28,
        color: rgb(0.94, 0.96, 0.96),
      });
      text("Description", 60, 289, 10, bold);
      text("Agreed terms", 382, 289, 10, bold);
      [
        ["Total service fee", revised ? "¥18,200" : "¥12,800"],
        ["Payment period", revised ? "15 days" : "30 days"],
        ["Late payment interest (annual)", revised ? "18.00%" : "10.00%"],
      ].forEach(([k, v], j) => {
        text(k, 60, 322 + j * 36, 12, regular);
        text(v, 382, 322 + j * 36, 13, bold);
        rule(335 + j * 36);
      });
      para(
        437,
        "All amounts are stated in Chinese yuan (CNY), exclusive of applicable taxes. The payment period begins upon receipt of a valid invoice. Interest accrues only on undisputed overdue amounts.",
      );
      section(513, "2.   Scope of Services");
      para(
        538,
        "The Provider shall deliver strategic consulting and design services as specified in Schedule A. All deliverables shall conform to the specifications agreed upon in writing by both parties.",
      );
      section(605, "3.   Term and Termination");
      para(
        630,
        "This Agreement shall remain in effect for a period of twelve months from the Effective Date. Either party may terminate this Agreement by providing written notice to the other party at least thirty days prior to the proposed termination date.",
      );
    } else if (i === 2) {
      [
        [
          "4.   Project planning",
          "The Provider shall prepare a written project plan with milestones, dependencies and resource allocations. The Client shall appoint one representative to approve changes to the plan.",
        ],
        [
          "5.   Delivery and review",
          "Each deliverable shall be supplied electronically for review. The Client shall identify any material deficiency in writing within ten business days of delivery.",
        ],
        [
          "6.   Acceptance",
          "The Provider will respond to written feedback and correct defects at its own cost. Final acceptance requires written confirmation from the designated representative of the Client.",
        ],
        [
          "7.   Changes to scope",
          "A change to the scope, timetable or fees must be recorded in a written change order signed by authorized representatives of both parties.",
        ],
      ].forEach(([k, v], j) => {
        section(205 + j * 130, k);
        para(232 + j * 130, v);
      });
    } else if (i === 3) {
      section(205, "8.   Confidentiality");
      para(
        235,
        "Each party shall protect the confidential information of the other party with reasonable care. Neither party shall disclose such information to any third party without prior written consent.",
      );
      if (!revised) para(300, "This duty survives termination for five years.");
      section(365, "9.   Ownership");
      para(
        395,
        "Upon receipt of payment in full, the Provider assigns to the Client the rights to the completed deliverables, except for pre-existing tools, methods and templates.",
      );
      section(495, "10.   Dispute resolution");
      para(
        525,
        "All disputes arising under this Agreement shall first be referred to senior representatives of the parties for good faith negotiation. The parties may jointly appoint an independent mediator.",
      );
    } else {
      section(205, "11.   Entire agreement");
      para(
        233,
        "This instrument and its schedules constitute the entire agreement between the parties and supersede all prior communications regarding its subject matter.",
      );
      para(
        336,
        "IN WITNESS WHEREOF, the parties have caused this Agreement to be executed by their duly authorized representatives as of the Effective Date.",
      );
      ["Meridian Advisory Ltd.", "Oakfield Studio Inc."].forEach((name, k) => {
        const x = 48 + 268 * k;
        text(name, x, 430, 14, title);
        text("_____________________________", x, 521);
        text("Authorized signature", x, 544, 10, regular, muted);
      });
    }
    rule(739);
    text(
      "MERIDIAN   /   " +
        (i === 4 && revised ? "INTERNAL USE" : "CONFIDENTIAL"),
      48,
      761,
      9,
      bold,
      muted,
    );
    text(
      "MSA-2026-014       •       " + i + "  /  4",
      437,
      761,
      9,
      regular,
      muted,
    );
    if (i === 3 && revised) page.translateContent(4, -3);
  }
  return doc.save();
}
