-- 4 new IMI Design blog articles (October 2026). Paste into Supabase SQL Editor and Run. Safe to run twice.
insert into blog_posts (slug, title, seo_title, excerpt, keywords, category, tags, services, author, cover_url, cover_alt, cover_w, cover_h, body_md, body_html, status, publish_at, updated_at) values
('bim-outsourcing-to-india-guide', 'BIM Outsourcing to India: A Practical Guide for Overseas Firms', 'BIM Outsourcing to India: A Practical Guide', 'How BIM outsourcing to India works: what to outsource, briefing a team, pilot projects, file standards, time zones, data security and quality.', 'BIM outsourcing India, outsourced BIM services, Revit modelling outsourcing, MEP BIM outsourcing, BIM production team, offshore BIM', 'BIM', array['BIM','BIM outsourcing','Revit','Coordination']::text[], array['services/bim-outsourcing/','services/bim-services/']::text[], 'IMI Design Engineering Team', '/blog/media/bim-outsourcing-to-india-guide.png', '3D model of a two-storey concrete frame with ducts, cable trays, sprinkler mains and chilled water pipes modelled in every ceiling void', 1200, 630, 'Architects, MEP consultants and contractors in the Middle East, North America and Australia increasingly use **BIM outsourcing to India** to add modelling and documentation capacity without adding permanent staff. Done well, it gives you a production team that works to your standards, often overnight. Done badly, it creates models you have to fix yourself. This guide covers what makes the difference.

## What to outsource (and what to keep)

The work that outsources best is **well-defined production work** where your team keeps control of the design:

- Revit modelling of architecture, structure and MEP from your drawings and markups
- MEP and fire protection modelling to LOD 300–400
- Clash detection runs and coordination reports
- [Combined services drawings](/blog/combined-services-drawings-csd-explained/) and builder''s work drawings
- [CAD to BIM](/blog/cad-to-bim-conversion-guide/) and scan to BIM for existing buildings
- Shop drawings, schedules and quantity take-offs
- Revit families and template development

What you should normally **keep in-house**: client relationships, design decisions, code compliance sign-off and authority submissions. Your engineer of record stays responsible for the design; the outsourced team provides capacity.

## Engineers or modellers?

Many BIM outsourcing teams are strong at software but have no design background. That works for simple architectural modelling, but MEP coordination needs people who understand **why** a system is laid out the way it is: duct pressure, drainage falls, sprinkler spacing, access and maintenance clearances. An engineering-led team resolves more clashes on its own and asks better questions.

## How to brief an outsourced BIM team

A good brief saves weeks. Send:

1. **Scope**: which disciplines, levels or zones, and what deliverables (RVT, DWG, PDF, IFC, clash reports).
2. **Level of development** per element category. Our [LOD guide](/blog/lod-in-bim-explained/) explains how to specify it.
3. **Your standards**: BIM Execution Plan, templates, title blocks, families, naming conventions, Revit version.
4. **Inputs**: current drawings or models, markups, specifications and any survey data.
5. **Schedule**: issue dates and review turnaround on your side.

## Start with a pilot

Before committing a whole project, give the team a **small paid pilot**: one floor, one system or one drawing set. Judge it on:

- Accuracy against your inputs
- Whether your standards were followed without reminders
- The quality of the questions asked
- Communication and turnaround

A pilot of one or two weeks tells you more than any portfolio.

## Time zones work in your favour

India runs on UTC+5:30:

| Your location | Overlap with India | Typical rhythm |
|---|---|---|
| UAE / Saudi Arabia | Most of the working day | Same-day review and changes |
| Australia (east coast) | Your afternoon, our morning | Calls in your afternoon, work back next morning |
| USA | Little or none | Send markups at close of business, updated model by morning |

The overnight rhythm with the Americas is one of the biggest advantages of offshore BIM production, provided issues are scheduled and markups are clear.

## Files, standards and data security

Agree these at the start:

- **Where files live**: your common data environment (such as Autodesk Construction Cloud or SharePoint) or a shared folder you control
- **Software versions**: the outsourced team works in your Revit version, not theirs
- **NDA and access**: who on the team can see your files, and that files stay within the shared environment
- **Handover**: native files with every issue, so you are never locked in

## How BIM outsourcing is priced

Three common models:

- **Fixed price per package**: for defined scopes such as a building model or a set of CSDs
- **Monthly dedicated team**: one or more modellers working as an extension of your team
- **Hourly**: for overflow work and short deadlines

Fixed packages suit first projects; a dedicated team suits firms with a steady pipeline.

## Red flags

- No questions about your standards before starting
- Reluctance to do a small pilot
- Models delivered without clash reports or progress notes
- Work only in the vendor''s own templates

## How we work

IMI Design is an engineering design and BIM consultancy in India. Our engineers design MEP, fire protection, structural and steel buildings as well as model them, and we work with firms in the [UAE](/services/bim-outsourcing/uae/), [Saudi Arabia](/services/bim-outsourcing/saudi-arabia/), the [USA](/services/bim-outsourcing/usa/) and [Australia](/services/bim-outsourcing/australia/). Read about our [BIM outsourcing services](/services/bim-outsourcing/) or [send us a sample for a pilot quotation](/contact/).', '<p>Architects, MEP consultants and contractors in the Middle East, North America and Australia increasingly use <strong>BIM outsourcing to India</strong> to add modelling and documentation capacity without adding permanent staff. Done well, it gives you a production team that works to your standards, often overnight. Done badly, it creates models you have to fix yourself. This guide covers what makes the difference.</p>
<h2>What to outsource (and what to keep)</h2>
<p>The work that outsources best is <strong>well-defined production work</strong> where your team keeps control of the design:</p>
<ul>
<li>Revit modelling of architecture, structure and MEP from your drawings and markups</li>
<li>MEP and fire protection modelling to LOD 300–400</li>
<li>Clash detection runs and coordination reports</li>
<li><a href="/blog/combined-services-drawings-csd-explained/">Combined services drawings</a> and builder&#39;s work drawings</li>
<li><a href="/blog/cad-to-bim-conversion-guide/">CAD to BIM</a> and scan to BIM for existing buildings</li>
<li>Shop drawings, schedules and quantity take-offs</li>
<li>Revit families and template development</li>
</ul>
<p>What you should normally <strong>keep in-house</strong>: client relationships, design decisions, code compliance sign-off and authority submissions. Your engineer of record stays responsible for the design; the outsourced team provides capacity.</p>
<h2>Engineers or modellers?</h2>
<p>Many BIM outsourcing teams are strong at software but have no design background. That works for simple architectural modelling, but MEP coordination needs people who understand <strong>why</strong> a system is laid out the way it is: duct pressure, drainage falls, sprinkler spacing, access and maintenance clearances. An engineering-led team resolves more clashes on its own and asks better questions.</p>
<h2>How to brief an outsourced BIM team</h2>
<p>A good brief saves weeks. Send:</p>
<ol>
<li><strong>Scope</strong>: which disciplines, levels or zones, and what deliverables (RVT, DWG, PDF, IFC, clash reports).</li>
<li><strong>Level of development</strong> per element category. Our <a href="/blog/lod-in-bim-explained/">LOD guide</a> explains how to specify it.</li>
<li><strong>Your standards</strong>: BIM Execution Plan, templates, title blocks, families, naming conventions, Revit version.</li>
<li><strong>Inputs</strong>: current drawings or models, markups, specifications and any survey data.</li>
<li><strong>Schedule</strong>: issue dates and review turnaround on your side.</li>
</ol>
<h2>Start with a pilot</h2>
<p>Before committing a whole project, give the team a <strong>small paid pilot</strong>: one floor, one system or one drawing set. Judge it on:</p>
<ul>
<li>Accuracy against your inputs</li>
<li>Whether your standards were followed without reminders</li>
<li>The quality of the questions asked</li>
<li>Communication and turnaround</li>
</ul>
<p>A pilot of one or two weeks tells you more than any portfolio.</p>
<h2>Time zones work in your favour</h2>
<p>India runs on UTC+5:30:</p>
<table>
<thead>
<tr>
<th>Your location</th>
<th>Overlap with India</th>
<th>Typical rhythm</th>
</tr>
</thead>
<tbody><tr>
<td>UAE / Saudi Arabia</td>
<td>Most of the working day</td>
<td>Same-day review and changes</td>
</tr>
<tr>
<td>Australia (east coast)</td>
<td>Your afternoon, our morning</td>
<td>Calls in your afternoon, work back next morning</td>
</tr>
<tr>
<td>USA</td>
<td>Little or none</td>
<td>Send markups at close of business, updated model by morning</td>
</tr>
</tbody></table>
<p>The overnight rhythm with the Americas is one of the biggest advantages of offshore BIM production, provided issues are scheduled and markups are clear.</p>
<h2>Files, standards and data security</h2>
<p>Agree these at the start:</p>
<ul>
<li><strong>Where files live</strong>: your common data environment (such as Autodesk Construction Cloud or SharePoint) or a shared folder you control</li>
<li><strong>Software versions</strong>: the outsourced team works in your Revit version, not theirs</li>
<li><strong>NDA and access</strong>: who on the team can see your files, and that files stay within the shared environment</li>
<li><strong>Handover</strong>: native files with every issue, so you are never locked in</li>
</ul>
<h2>How BIM outsourcing is priced</h2>
<p>Three common models:</p>
<ul>
<li><strong>Fixed price per package</strong>: for defined scopes such as a building model or a set of CSDs</li>
<li><strong>Monthly dedicated team</strong>: one or more modellers working as an extension of your team</li>
<li><strong>Hourly</strong>: for overflow work and short deadlines</li>
</ul>
<p>Fixed packages suit first projects; a dedicated team suits firms with a steady pipeline.</p>
<h2>Red flags</h2>
<ul>
<li>No questions about your standards before starting</li>
<li>Reluctance to do a small pilot</li>
<li>Models delivered without clash reports or progress notes</li>
<li>Work only in the vendor&#39;s own templates</li>
</ul>
<h2>How we work</h2>
<p>IMI Design is an engineering design and BIM consultancy in India. Our engineers design MEP, fire protection, structural and steel buildings as well as model them, and we work with firms in the <a href="/services/bim-outsourcing/uae/">UAE</a>, <a href="/services/bim-outsourcing/saudi-arabia/">Saudi Arabia</a>, the <a href="/services/bim-outsourcing/usa/">USA</a> and <a href="/services/bim-outsourcing/australia/">Australia</a>. Read about our <a href="/services/bim-outsourcing/">BIM outsourcing services</a> or <a href="/contact/">send us a sample for a pilot quotation</a>.</p>
', 'published', '2026-10-12T09:00:00+05:30', '2026-10-12T09:00:00+05:30'),
('combined-services-drawings-csd-explained', 'Combined Services Drawings (CSD): What They Are and Why Contractors Need Them', 'Combined Services Drawings (CSD) Explained', 'What a combined services drawing (CSD) shows, how it is produced from a coordinated BIM model, who signs it off, and the mistakes that cause rework on site.', 'combined services drawing, CSD drawings, coordinated services drawing, MEP coordination drawings, ceiling void coordination, MEP shop drawings', 'MEP & Fire', array['MEP','Coordination','BIM','Shop drawings']::text[], array['services/bim-services/','services/mep-design/']::text[], 'IMI Design Engineering Team', '/blog/media/combined-services-drawings-csd-explained.png', '3D model of a coordinated ceiling void with an HVAC duct, two cable trays, a sprinkler main and chilled water pipes stacked below a concrete beam', 1200, 630, 'A **combined services drawing (CSD)**, also called a coordinated services drawing, shows every building service in an area on one drawing: ducts, pipes, cable trays, sprinkler mains and drainage, with their sizes, levels and clearances. It is the drawing that proves all the services actually fit in the ceiling void and shafts before anything is installed.

## Why CSDs matter

Each MEP discipline is usually designed separately: the HVAC engineer lays out ducts, the electrical engineer cable trays, the fire engineer sprinkler mains. Each drawing works on its own. Put them together in a 600 mm ceiling void under a 700 mm beam and they often don''t.

Without a CSD, these clashes are found on site, where they cost the most: installed work is taken down, ducts are re-made, beams get cored without structural approval, and the ceiling height drops. A CSD moves that problem to the drawing board.

## What a CSD shows

A good combined services drawing includes:

- **Every service** in the area, drawn in a distinct line type or colour
- **Sizes** of ducts, pipes and trays
- **Levels**: bottom-of-duct, centre-line or bottom-of-tray levels from finished floor
- **Sections** through the most congested zones, showing the stacking order
- **Structure**: beams, columns and slab edges with their depths
- **Clearances** for insulation, access, maintenance and the ceiling system
- **Sleeves and openings** through walls and beams, cross-referenced to [builder''s work drawings](/glossary/#builder-s-work-drawings-bwd)

## The stacking order

Most CSDs follow an agreed priority so decisions are consistent:

1. **Gravity drainage** first, because it needs a continuous fall and can''t go up and over obstacles
2. **Large ducts**, which have the least flexibility
3. **Sprinkler mains** and other large pipes
4. **Cable trays**, with space above for pulling cables
5. **Small pipes and conduits**, which can bend around everything else

Lighting and ceiling grid zones are reserved at the bottom of the void.

## How CSDs are produced from BIM

Today most CSDs come from a coordinated BIM model rather than overlaid 2D drawings:

1. Each discipline is modelled in Revit at [LOD 350](/blog/lod-in-bim-explained/), including supports and insulation
2. The models are combined and checked with [clash detection](/blog/bim-clash-detection-saves-money/)
3. Clashes are resolved by rerouting, resizing or changing levels, with design changes agreed by each engineer
4. Plans and sections are cut from the coordinated model and annotated as the CSD

Because the drawing comes from the model, plan and section always agree.

## Who signs it off?

Usually the MEP contractor produces the CSD from the consultant''s design, and the consultant reviews it for design intent. The main contractor checks it against the structure and architectural ceilings, and on many projects it must be approved before installation starts. Make the approval route clear in the contract.

## Common mistakes

- **Leaving out insulation and supports.** A duct that fits without insulation and hangers often doesn''t fit with them.
- **No sections.** Plans alone can''t show stacking in congested corridors.
- **Ignoring access.** Valves, dampers and fan coil units need space to be maintained.
- **Coordinating too late.** CSDs started after installation begins only document problems.

## How we help

We model MEP and fire protection services in Revit, coordinate them with the structure, and produce combined services and builder''s work drawings for contractors and consultants in India and overseas. See our [BIM coordination services](/services/bim-services/) and [BIM outsourcing for contractors](/services/bim-outsourcing/), or [send us your drawings](/contact/).', '<p>A <strong>combined services drawing (CSD)</strong>, also called a coordinated services drawing, shows every building service in an area on one drawing: ducts, pipes, cable trays, sprinkler mains and drainage, with their sizes, levels and clearances. It is the drawing that proves all the services actually fit in the ceiling void and shafts before anything is installed.</p>
<h2>Why CSDs matter</h2>
<p>Each MEP discipline is usually designed separately: the HVAC engineer lays out ducts, the electrical engineer cable trays, the fire engineer sprinkler mains. Each drawing works on its own. Put them together in a 600 mm ceiling void under a 700 mm beam and they often don&#39;t.</p>
<p>Without a CSD, these clashes are found on site, where they cost the most: installed work is taken down, ducts are re-made, beams get cored without structural approval, and the ceiling height drops. A CSD moves that problem to the drawing board.</p>
<h2>What a CSD shows</h2>
<p>A good combined services drawing includes:</p>
<ul>
<li><strong>Every service</strong> in the area, drawn in a distinct line type or colour</li>
<li><strong>Sizes</strong> of ducts, pipes and trays</li>
<li><strong>Levels</strong>: bottom-of-duct, centre-line or bottom-of-tray levels from finished floor</li>
<li><strong>Sections</strong> through the most congested zones, showing the stacking order</li>
<li><strong>Structure</strong>: beams, columns and slab edges with their depths</li>
<li><strong>Clearances</strong> for insulation, access, maintenance and the ceiling system</li>
<li><strong>Sleeves and openings</strong> through walls and beams, cross-referenced to <a href="/glossary/#builder-s-work-drawings-bwd">builder&#39;s work drawings</a></li>
</ul>
<h2>The stacking order</h2>
<p>Most CSDs follow an agreed priority so decisions are consistent:</p>
<ol>
<li><strong>Gravity drainage</strong> first, because it needs a continuous fall and can&#39;t go up and over obstacles</li>
<li><strong>Large ducts</strong>, which have the least flexibility</li>
<li><strong>Sprinkler mains</strong> and other large pipes</li>
<li><strong>Cable trays</strong>, with space above for pulling cables</li>
<li><strong>Small pipes and conduits</strong>, which can bend around everything else</li>
</ol>
<p>Lighting and ceiling grid zones are reserved at the bottom of the void.</p>
<h2>How CSDs are produced from BIM</h2>
<p>Today most CSDs come from a coordinated BIM model rather than overlaid 2D drawings:</p>
<ol>
<li>Each discipline is modelled in Revit at <a href="/blog/lod-in-bim-explained/">LOD 350</a>, including supports and insulation</li>
<li>The models are combined and checked with <a href="/blog/bim-clash-detection-saves-money/">clash detection</a></li>
<li>Clashes are resolved by rerouting, resizing or changing levels, with design changes agreed by each engineer</li>
<li>Plans and sections are cut from the coordinated model and annotated as the CSD</li>
</ol>
<p>Because the drawing comes from the model, plan and section always agree.</p>
<h2>Who signs it off?</h2>
<p>Usually the MEP contractor produces the CSD from the consultant&#39;s design, and the consultant reviews it for design intent. The main contractor checks it against the structure and architectural ceilings, and on many projects it must be approved before installation starts. Make the approval route clear in the contract.</p>
<h2>Common mistakes</h2>
<ul>
<li><strong>Leaving out insulation and supports.</strong> A duct that fits without insulation and hangers often doesn&#39;t fit with them.</li>
<li><strong>No sections.</strong> Plans alone can&#39;t show stacking in congested corridors.</li>
<li><strong>Ignoring access.</strong> Valves, dampers and fan coil units need space to be maintained.</li>
<li><strong>Coordinating too late.</strong> CSDs started after installation begins only document problems.</li>
</ul>
<h2>How we help</h2>
<p>We model MEP and fire protection services in Revit, coordinate them with the structure, and produce combined services and builder&#39;s work drawings for contractors and consultants in India and overseas. See our <a href="/services/bim-services/">BIM coordination services</a> and <a href="/services/bim-outsourcing/">BIM outsourcing for contractors</a>, or <a href="/contact/">send us your drawings</a>.</p>
', 'published', '2026-10-14T09:00:00+05:30', '2026-10-14T09:00:00+05:30'),
('cad-to-bim-conversion-guide', 'CAD to BIM Conversion: Process, LOD and What to Expect', 'CAD to BIM Conversion: Process and LOD Guide', 'How CAD to BIM conversion works: the inputs you need, how drawings are checked, which LOD to ask for, what drives effort and common pitfalls.', 'CAD to BIM conversion, CAD to Revit, 2D to 3D BIM, DWG to Revit, PDF to Revit model, CAD to BIM services', 'BIM', array['BIM','CAD to BIM','Revit','Existing buildings']::text[], array['services/bim-outsourcing/','services/bim-services/']::text[], 'IMI Design Engineering Team', '/blog/media/cad-to-bim-conversion-guide.png', '3D model showing a 2D floor plan on the left and the same plan extruded into a Revit building model with walls, columns and a slab on the right', 1200, 630, '**CAD to BIM conversion** turns existing 2D drawings, in DWG or PDF, into an intelligent 3D model, usually in Revit. It is used to coordinate new services in an existing building, to plan a refurbishment, to give a facility team a working model, or to bring a project that started in 2D into a BIM workflow.

## When CAD to BIM makes sense

- **Refurbishments and fit-outs**, where new MEP has to fit around existing structure
- **Projects switching to BIM** mid-design, often because an authority or client requires it
- **Facility management**, where an owner wants a model of the building and its plant
- **Portfolio records** for owners with many buildings drawn in 2D

If the drawings don''t reflect what was built, consider **scan to BIM** instead or as well: a laser survey captures the building as it is, and the model is built from the point cloud.

## What you need to provide

The quality of the model depends on the inputs:

- **Floor plans, sections and elevations** for every level, ideally in DWG
- **Structural drawings**: grids, column and beam sizes, slab levels
- **MEP drawings** if services are to be modelled
- **Your standards**: Revit version, template, naming and LOD
- **Known differences**: notes of anything built differently from the drawings

PDF drawings work, but DWG is faster and more accurate because dimensions can be read directly.

## How the conversion runs

1. **Drawing review.** Drawings are checked against each other. Plans that don''t match sections, missing levels and conflicting dimensions are listed as questions before modelling starts.
2. **Set-up.** Levels, grids and shared coordinates are created in your template.
3. **Structure and architecture.** Columns, beams, slabs, walls, openings, stairs and roofs are modelled.
4. **MEP**, if in scope: main ducts, pipes, trays and plant to the agreed LOD.
5. **Checks.** The model is compared against the drawings sheet by sheet, and views and sheets are set up as agreed.
6. **Delivery.** Native RVT, plus IFC and DWG exports if needed, with a list of assumptions made.

## Which LOD should you ask for?

For most CAD to BIM work, **LOD 300** is right: elements at their correct size and position, ready for drawings and coordination. Ask for **LOD 350** for the services you want to coordinate in detail, and only ask for more if something will be fabricated from the model. Our [LOD guide](/blog/lod-in-bim-explained/) explains each level.

## What affects time and cost

- **Building size and number of levels**
- **Complexity**: curved walls, sloping roofs and irregular structure take longer than repetitive floors
- **Disciplines** included: architecture only, or structure and MEP too
- **Quality of the drawings**: contradictions take time to resolve
- **LOD and information** required: parameters for schedules or facility management add effort

A short sample, such as one typical floor, is the most reliable way to get an accurate quote and check quality.

## Common pitfalls

- **Assuming the drawings are as built.** Old drawings rarely match the building exactly; say so in the brief.
- **Not agreeing what to model.** Decide early whether furniture, small pipes and conduits are included.
- **Skipping shared coordinates.** Without them the model won''t line up with other disciplines or a survey.

## How we help

We convert DWG and PDF drawings into Revit models for architects, consultants, contractors and building owners, and coordinate them with new MEP and structural work. See our [BIM outsourcing services](/services/bim-outsourcing/) or [send a sample floor for a quote](/contact/).', '<p><strong>CAD to BIM conversion</strong> turns existing 2D drawings, in DWG or PDF, into an intelligent 3D model, usually in Revit. It is used to coordinate new services in an existing building, to plan a refurbishment, to give a facility team a working model, or to bring a project that started in 2D into a BIM workflow.</p>
<h2>When CAD to BIM makes sense</h2>
<ul>
<li><strong>Refurbishments and fit-outs</strong>, where new MEP has to fit around existing structure</li>
<li><strong>Projects switching to BIM</strong> mid-design, often because an authority or client requires it</li>
<li><strong>Facility management</strong>, where an owner wants a model of the building and its plant</li>
<li><strong>Portfolio records</strong> for owners with many buildings drawn in 2D</li>
</ul>
<p>If the drawings don&#39;t reflect what was built, consider <strong>scan to BIM</strong> instead or as well: a laser survey captures the building as it is, and the model is built from the point cloud.</p>
<h2>What you need to provide</h2>
<p>The quality of the model depends on the inputs:</p>
<ul>
<li><strong>Floor plans, sections and elevations</strong> for every level, ideally in DWG</li>
<li><strong>Structural drawings</strong>: grids, column and beam sizes, slab levels</li>
<li><strong>MEP drawings</strong> if services are to be modelled</li>
<li><strong>Your standards</strong>: Revit version, template, naming and LOD</li>
<li><strong>Known differences</strong>: notes of anything built differently from the drawings</li>
</ul>
<p>PDF drawings work, but DWG is faster and more accurate because dimensions can be read directly.</p>
<h2>How the conversion runs</h2>
<ol>
<li><strong>Drawing review.</strong> Drawings are checked against each other. Plans that don&#39;t match sections, missing levels and conflicting dimensions are listed as questions before modelling starts.</li>
<li><strong>Set-up.</strong> Levels, grids and shared coordinates are created in your template.</li>
<li><strong>Structure and architecture.</strong> Columns, beams, slabs, walls, openings, stairs and roofs are modelled.</li>
<li><strong>MEP</strong>, if in scope: main ducts, pipes, trays and plant to the agreed LOD.</li>
<li><strong>Checks.</strong> The model is compared against the drawings sheet by sheet, and views and sheets are set up as agreed.</li>
<li><strong>Delivery.</strong> Native RVT, plus IFC and DWG exports if needed, with a list of assumptions made.</li>
</ol>
<h2>Which LOD should you ask for?</h2>
<p>For most CAD to BIM work, <strong>LOD 300</strong> is right: elements at their correct size and position, ready for drawings and coordination. Ask for <strong>LOD 350</strong> for the services you want to coordinate in detail, and only ask for more if something will be fabricated from the model. Our <a href="/blog/lod-in-bim-explained/">LOD guide</a> explains each level.</p>
<h2>What affects time and cost</h2>
<ul>
<li><strong>Building size and number of levels</strong></li>
<li><strong>Complexity</strong>: curved walls, sloping roofs and irregular structure take longer than repetitive floors</li>
<li><strong>Disciplines</strong> included: architecture only, or structure and MEP too</li>
<li><strong>Quality of the drawings</strong>: contradictions take time to resolve</li>
<li><strong>LOD and information</strong> required: parameters for schedules or facility management add effort</li>
</ul>
<p>A short sample, such as one typical floor, is the most reliable way to get an accurate quote and check quality.</p>
<h2>Common pitfalls</h2>
<ul>
<li><strong>Assuming the drawings are as built.</strong> Old drawings rarely match the building exactly; say so in the brief.</li>
<li><strong>Not agreeing what to model.</strong> Decide early whether furniture, small pipes and conduits are included.</li>
<li><strong>Skipping shared coordinates.</strong> Without them the model won&#39;t line up with other disciplines or a survey.</li>
</ul>
<h2>How we help</h2>
<p>We convert DWG and PDF drawings into Revit models for architects, consultants, contractors and building owners, and coordinate them with new MEP and structural work. See our <a href="/services/bim-outsourcing/">BIM outsourcing services</a> or <a href="/contact/">send a sample floor for a quote</a>.</p>
', 'published', '2026-10-15T09:00:00+05:30', '2026-10-15T09:00:00+05:30'),
('mep-shop-drawings-guide', 'MEP Shop Drawings: What They Include and How They Get Approved', 'MEP Shop Drawings: Contents and Approval Guide', 'What MEP shop drawings are, how they differ from design drawings, what HVAC, plumbing, electrical and fire drawings show, and how to get approval.', 'MEP shop drawings, HVAC shop drawings, duct shop drawings, plumbing shop drawings, fire fighting shop drawings, shop drawing approval', 'MEP & Fire', array['MEP','Shop drawings','Coordination','Contractors']::text[], array['services/mep-design/','services/bim-outsourcing/']::text[], 'IMI Design Engineering Team', '/blog/media/mep-shop-drawings-guide.png', '3D model of a fabricated supply duct run with flanged joints, hanger rods, support channels and an insulated section', 1200, 630, '**MEP shop drawings** are the detailed drawings a contractor prepares to show exactly how mechanical, electrical, plumbing and fire protection systems will be fabricated and installed. They turn the consultant''s design into something the site team can build, and on most projects they must be approved before work starts.

## Design drawings vs shop drawings

| Design drawings | Shop drawings |
|---|---|
| Prepared by the consultant | Prepared by the contractor (or their drafting team) |
| Show design intent: routes, sizes, equipment | Show exact installation: fittings, levels, supports |
| Often schematic in congested areas | Coordinated with structure and other trades |
| Generic equipment | Approved manufacturers'' equipment with real dimensions |

## What MEP shop drawings should include

### HVAC
- Duct routes with sizes, **bottom-of-duct levels**, fittings, dampers and access doors
- Diffuser and grille positions coordinated with the ceiling layout
- Chilled water or refrigerant pipe routes, sizes and valves
- Equipment with the approved manufacturer''s dimensions, connections and service space
- Supports and hangers, insulation thickness

### Plumbing and drainage
- Pipe routes, sizes and materials
- **Drainage falls** and invert levels
- Cleanouts, vents and access points
- Sleeves through walls and slabs

### Electrical
- Cable tray and trunking routes with sizes and levels
- Distribution boards, panels and their clearances
- Containment crossing points with other services

### Fire protection
- Sprinkler head layout coordinated with lights, diffusers and ceiling grid
- Pipe sizes, hanger spacing and valve positions
- Hydrant and hose reel locations, riser diagrams and pump room layouts

## Coordinate before you submit

Most rejected shop drawings fail on **coordination**, not on the individual system. A duct shop drawing that clashes with the sprinkler main, or a tray route through a beam, will come back with comments. The fastest route to approval is a coordinated model and [combined services drawings](/blog/combined-services-drawings-csd-explained/) first, then system shop drawings cut from the same model.

## Getting approval first time

1. **Use approved materials.** Equipment must match approved submittals, with real dimensions.
2. **Show levels everywhere.** Reviewers look for bottom-of-duct, tray and invert levels.
3. **Include sections** through congested corridors, risers and plant rooms.
4. **Reference the design.** Note any deviation from the consultant''s drawings and why.
5. **Follow the project''s sheet standards**: title block, numbering, revision clouds and transmittals.
6. **Respond to comments clearly**, with a comment log showing how each was closed.

## Shop drawings from BIM

Producing shop drawings from a Revit model at [LOD 400](/blog/lod-in-bim-explained/) means plans, sections and schedules always agree, quantities come straight from the model, and changes update everywhere at once. Duct and pipe spool drawings can be taken from the same model for prefabrication.

## How we help

We prepare MEP and fire protection shop drawings and combined services drawings for contractors in India and overseas, coordinated in Revit with the structure and architecture. See our [MEP design services](/services/mep-design/), [BIM outsourcing for contractors](/services/bim-outsourcing/) and our pages for the [UAE](/services/bim-outsourcing/uae/) and [Saudi Arabia](/services/bim-outsourcing/saudi-arabia/), or [send us your design drawings](/contact/).', '<p><strong>MEP shop drawings</strong> are the detailed drawings a contractor prepares to show exactly how mechanical, electrical, plumbing and fire protection systems will be fabricated and installed. They turn the consultant&#39;s design into something the site team can build, and on most projects they must be approved before work starts.</p>
<h2>Design drawings vs shop drawings</h2>
<table>
<thead>
<tr>
<th>Design drawings</th>
<th>Shop drawings</th>
</tr>
</thead>
<tbody><tr>
<td>Prepared by the consultant</td>
<td>Prepared by the contractor (or their drafting team)</td>
</tr>
<tr>
<td>Show design intent: routes, sizes, equipment</td>
<td>Show exact installation: fittings, levels, supports</td>
</tr>
<tr>
<td>Often schematic in congested areas</td>
<td>Coordinated with structure and other trades</td>
</tr>
<tr>
<td>Generic equipment</td>
<td>Approved manufacturers&#39; equipment with real dimensions</td>
</tr>
</tbody></table>
<h2>What MEP shop drawings should include</h2>
<h3>HVAC</h3>
<ul>
<li>Duct routes with sizes, <strong>bottom-of-duct levels</strong>, fittings, dampers and access doors</li>
<li>Diffuser and grille positions coordinated with the ceiling layout</li>
<li>Chilled water or refrigerant pipe routes, sizes and valves</li>
<li>Equipment with the approved manufacturer&#39;s dimensions, connections and service space</li>
<li>Supports and hangers, insulation thickness</li>
</ul>
<h3>Plumbing and drainage</h3>
<ul>
<li>Pipe routes, sizes and materials</li>
<li><strong>Drainage falls</strong> and invert levels</li>
<li>Cleanouts, vents and access points</li>
<li>Sleeves through walls and slabs</li>
</ul>
<h3>Electrical</h3>
<ul>
<li>Cable tray and trunking routes with sizes and levels</li>
<li>Distribution boards, panels and their clearances</li>
<li>Containment crossing points with other services</li>
</ul>
<h3>Fire protection</h3>
<ul>
<li>Sprinkler head layout coordinated with lights, diffusers and ceiling grid</li>
<li>Pipe sizes, hanger spacing and valve positions</li>
<li>Hydrant and hose reel locations, riser diagrams and pump room layouts</li>
</ul>
<h2>Coordinate before you submit</h2>
<p>Most rejected shop drawings fail on <strong>coordination</strong>, not on the individual system. A duct shop drawing that clashes with the sprinkler main, or a tray route through a beam, will come back with comments. The fastest route to approval is a coordinated model and <a href="/blog/combined-services-drawings-csd-explained/">combined services drawings</a> first, then system shop drawings cut from the same model.</p>
<h2>Getting approval first time</h2>
<ol>
<li><strong>Use approved materials.</strong> Equipment must match approved submittals, with real dimensions.</li>
<li><strong>Show levels everywhere.</strong> Reviewers look for bottom-of-duct, tray and invert levels.</li>
<li><strong>Include sections</strong> through congested corridors, risers and plant rooms.</li>
<li><strong>Reference the design.</strong> Note any deviation from the consultant&#39;s drawings and why.</li>
<li><strong>Follow the project&#39;s sheet standards</strong>: title block, numbering, revision clouds and transmittals.</li>
<li><strong>Respond to comments clearly</strong>, with a comment log showing how each was closed.</li>
</ol>
<h2>Shop drawings from BIM</h2>
<p>Producing shop drawings from a Revit model at <a href="/blog/lod-in-bim-explained/">LOD 400</a> means plans, sections and schedules always agree, quantities come straight from the model, and changes update everywhere at once. Duct and pipe spool drawings can be taken from the same model for prefabrication.</p>
<h2>How we help</h2>
<p>We prepare MEP and fire protection shop drawings and combined services drawings for contractors in India and overseas, coordinated in Revit with the structure and architecture. See our <a href="/services/mep-design/">MEP design services</a>, <a href="/services/bim-outsourcing/">BIM outsourcing for contractors</a> and our pages for the <a href="/services/bim-outsourcing/uae/">UAE</a> and <a href="/services/bim-outsourcing/saudi-arabia/">Saudi Arabia</a>, or <a href="/contact/">send us your design drawings</a>.</p>
', 'published', '2026-10-16T09:00:00+05:30', '2026-10-16T09:00:00+05:30')
on conflict (slug) do nothing;
