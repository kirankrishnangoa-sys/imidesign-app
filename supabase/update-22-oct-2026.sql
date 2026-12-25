-- IMI Design app · update of 22 October 2026 (drawing names, Google reviews, website text, calculations, fire NOC)
-- Run once in Supabase → SQL Editor, then upload the app. Safe to run again, including if you ran an earlier version of this file.

-- IMI Design app · ISO 19650 drawing names, status codes and revisions
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- Adds columns only: existing drawings, revisions and issue sheets are not changed.

-- the project's code used at the start of every drawing name (e.g. 2601 or VDG01)
alter table projects add column if not exists info_code text;

-- the parts of a drawing's name: Project-Originator-Zone-Level-Type-Discipline-Number
alter table drawings add column if not exists volume text;     -- zone, e.g. ZZ
alter table drawings add column if not exists level text;      -- e.g. 00, 01, B1, ZZ
alter table drawings add column if not exists doc_type text;   -- e.g. DR drawing, CA calculations, SP specification
alter table drawings add column if not exists role text;       -- discipline code, e.g. P, FP, E, M
alter table drawings add column if not exists seq text;        -- e.g. 0001

-- status (suitability) code of each revision: S0 to S4, A1 to A3, B1, CR
alter table drawing_revisions add column if not exists suitability text;
-- the status code an issue sheet issues at (e.g. S4 for approval, A1 for construction)
alter table transmittals add column if not exists suitability text;

-- IMI Design app · Google review requests
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.
-- When a project is marked Complete, the daily job emails the client your Google review link,
-- then one gentle reminder a week later. Turn it on or off in Settings → Reminders & alerts.

alter table projects add column if not exists completed_at timestamptz;
alter table projects add column if not exists review_status text;      -- sent, reminded, reviewed, skipped
alter table projects add column if not exists review_sent_at timestamptz;
alter table projects add column if not exists review_reminded_at timestamptz;

-- note when a project becomes Complete, so the request goes out the next morning
create or replace function stamp_project_completed() returns trigger language plpgsql as $$
begin
  if new.status = 'complete' and (tg_op = 'INSERT' or old.status is distinct from 'complete') then new.completed_at := now(); end if;
  if new.status <> 'complete' then new.completed_at := null; end if;
  return new;
end $$;
drop trigger if exists projects_completed on projects;
create trigger projects_completed before insert or update of status on projects for each row execute function stamp_project_completed();

-- projects that were already complete before this feature: don't email those clients automatically
-- (you can still send them a request by hand from the project page)
update projects set review_status = 'skipped' where status = 'complete' and review_status is null and completed_at is null;

-- IMI Design · make the blog and projects match the website (October 2026)
-- Run once in Supabase → SQL Editor, then press Publish website in the app. Safe to run again.
-- Each article is only changed if you haven't edited it in the app since it was first loaded;
-- the result at the end lists any article that was skipped, so you can fix it by hand in Website → Blog.

update blog_posts set body_md = $imi$If you're building a villa, a hotel or an office in Goa, your architect will sooner or later ask who is doing the **MEP**. This guide explains what an MEP consultant does, when to bring one in, and what you should expect to receive.

## What MEP stands for

MEP is short for **mechanical, electrical and plumbing**: the systems that make a building comfortable, powered and supplied with water.

- **Mechanical** usually means HVAC: heating, ventilation and air conditioning. In Goa that is mostly cooling, fresh air and dehumidification.
- **Electrical** covers power distribution, lighting, small power, earthing, lightning protection, backup power and low-voltage systems such as data and CCTV.
- **Plumbing** covers water supply, hot water, drainage, storm water, rainwater harvesting and sewage treatment.

Fire protection is closely related and is often designed by the same team. We cover it separately in our guide to [fire protection system design](/services/fire-protection-design/).

## What an MEP consultant actually does

An MEP consultant is an engineer who **designs** these systems. They don't supply or install equipment; contractors do that from the consultant's drawings. The work usually follows these steps.

### 1. Design basis

Before drawing anything, the consultant agrees the design conditions with you and the architect: indoor temperatures, how many people use each space, the electrical supply available, water sources and the codes to follow. In India these are the National Building Code 2016 and the relevant IS standards.

### 2. Calculations

Every system is sized from calculations, not guesswork:

- **Heat load** for each room decides the air conditioning capacity.
- **Electrical load** decides the transformer or supply connection, cable sizes and distribution boards.
- **Water demand** decides tank sizes, pump capacity and pipe sizes.

Undersized systems leave rooms warm and breakers tripping. Oversized systems waste money on equipment and electricity for the life of the building.

### 3. Layouts and schematics

The consultant then produces floor-by-floor layouts, riser diagrams and single-line diagrams showing where every duct, cable tray and pipe runs and how big it is.

### 4. Coordination

This is where many projects go wrong. Ducts, pipes and cable trays all compete for the same ceiling void as beams and sprinkler mains. A good MEP consultant checks every route against the structure, ideally in a 3D [BIM model](/blog/bim-clash-detection-saves-money/) or at least in sections, so clashes are fixed before construction.

### 5. Specifications and BOQ

Finally, the consultant writes the technical specifications and bill of quantities that contractors price against, so you can compare quotes like for like.

## When should you appoint an MEP consultant?

As early as possible: ideally at concept stage, alongside the architect and structural engineer. Early involvement lets the team plan:

- shaft sizes and locations,
- ceiling heights that leave enough room for ducts,
- plant rooms, electrical rooms and tank locations,
- beam depths and openings for services.

Appointing an MEP consultant after the structure is designed often means compromises: lower ceilings, exposed services or costly holes cut through beams.

## What drawings should you receive?

For a typical project, expect:

| Deliverable | Purpose |
|---|---|
| Design basis report | Records what was agreed before design |
| Calculations | Heat load, electrical load, cable and pipe sizing |
| Layouts | HVAC, electrical and plumbing layouts for each floor |
| Schematics | Riser diagrams and single-line diagrams |
| Coordinated drawings | Services checked against structure and each other |
| BOQ and specifications | For tendering and contractor selection |

## Why MEP design matters more in Goa

Goa's coastal climate puts extra demands on building services. High humidity for much of the year affects comfort and can cause condensation and mould if fresh air is not handled properly. Salt-laden air corrodes outdoor units and exposed metal near the coast. And the monsoon brings intense rainfall, so storm water drainage needs to be sized for it. We cover this in more detail in [designing buildings for Goa's coastal climate](/blog/designing-for-goa-coastal-climate/).

## How much does MEP design cost?

Fees depend on the building's size, use and complexity, and on whether you need design only or design with BIM coordination and site support. MEP systems typically make up a significant share of total construction cost, so a well-designed system usually saves far more than the design fee through right-sized equipment and fewer changes on site.

## Talk to us

IMI Design is a young engineering practice in Vasco da Gama. We design [plumbing](/services/plumbing-design/), [fire protection and fire alarm](/services/fire-protection-design/), and [HVAC and electrical](/services/mep-design/) systems for buildings in Goa, with every size backed by a calculation. [Send us your drawings](/contact/) and we'll tell you what your project needs.$imi$, body_html = $imi$<p>If you&#39;re building a villa, a hotel or an office in Goa, your architect will sooner or later ask who is doing the <strong>MEP</strong>. This guide explains what an MEP consultant does, when to bring one in, and what you should expect to receive.</p>
<h2>What MEP stands for</h2>
<p>MEP is short for <strong>mechanical, electrical and plumbing</strong>: the systems that make a building comfortable, powered and supplied with water.</p>
<ul>
<li><strong>Mechanical</strong> usually means HVAC: heating, ventilation and air conditioning. In Goa that is mostly cooling, fresh air and dehumidification.</li>
<li><strong>Electrical</strong> covers power distribution, lighting, small power, earthing, lightning protection, backup power and low-voltage systems such as data and CCTV.</li>
<li><strong>Plumbing</strong> covers water supply, hot water, drainage, storm water, rainwater harvesting and sewage treatment.</li>
</ul>
<p>Fire protection is closely related and is often designed by the same team. We cover it separately in our guide to <a href="/services/fire-protection-design/">fire protection system design</a>.</p>
<h2>What an MEP consultant actually does</h2>
<p>An MEP consultant is an engineer who <strong>designs</strong> these systems. They don&#39;t supply or install equipment; contractors do that from the consultant&#39;s drawings. The work usually follows these steps.</p>
<h3>1. Design basis</h3>
<p>Before drawing anything, the consultant agrees the design conditions with you and the architect: indoor temperatures, how many people use each space, the electrical supply available, water sources and the codes to follow. In India these are the National Building Code 2016 and the relevant IS standards.</p>
<h3>2. Calculations</h3>
<p>Every system is sized from calculations, not guesswork:</p>
<ul>
<li><strong>Heat load</strong> for each room decides the air conditioning capacity.</li>
<li><strong>Electrical load</strong> decides the transformer or supply connection, cable sizes and distribution boards.</li>
<li><strong>Water demand</strong> decides tank sizes, pump capacity and pipe sizes.</li>
</ul>
<p>Undersized systems leave rooms warm and breakers tripping. Oversized systems waste money on equipment and electricity for the life of the building.</p>
<h3>3. Layouts and schematics</h3>
<p>The consultant then produces floor-by-floor layouts, riser diagrams and single-line diagrams showing where every duct, cable tray and pipe runs and how big it is.</p>
<h3>4. Coordination</h3>
<p>This is where many projects go wrong. Ducts, pipes and cable trays all compete for the same ceiling void as beams and sprinkler mains. A good MEP consultant checks every route against the structure, ideally in a 3D <a href="/blog/bim-clash-detection-saves-money/">BIM model</a> or at least in sections, so clashes are fixed before construction.</p>
<h3>5. Specifications and BOQ</h3>
<p>Finally, the consultant writes the technical specifications and bill of quantities that contractors price against, so you can compare quotes like for like.</p>
<h2>When should you appoint an MEP consultant?</h2>
<p>As early as possible: ideally at concept stage, alongside the architect and structural engineer. Early involvement lets the team plan:</p>
<ul>
<li>shaft sizes and locations,</li>
<li>ceiling heights that leave enough room for ducts,</li>
<li>plant rooms, electrical rooms and tank locations,</li>
<li>beam depths and openings for services.</li>
</ul>
<p>Appointing an MEP consultant after the structure is designed often means compromises: lower ceilings, exposed services or costly holes cut through beams.</p>
<h2>What drawings should you receive?</h2>
<p>For a typical project, expect:</p>
<table>
<thead>
<tr>
<th>Deliverable</th>
<th>Purpose</th>
</tr>
</thead>
<tbody><tr>
<td>Design basis report</td>
<td>Records what was agreed before design</td>
</tr>
<tr>
<td>Calculations</td>
<td>Heat load, electrical load, cable and pipe sizing</td>
</tr>
<tr>
<td>Layouts</td>
<td>HVAC, electrical and plumbing layouts for each floor</td>
</tr>
<tr>
<td>Schematics</td>
<td>Riser diagrams and single-line diagrams</td>
</tr>
<tr>
<td>Coordinated drawings</td>
<td>Services checked against structure and each other</td>
</tr>
<tr>
<td>BOQ and specifications</td>
<td>For tendering and contractor selection</td>
</tr>
</tbody></table>
<h2>Why MEP design matters more in Goa</h2>
<p>Goa&#39;s coastal climate puts extra demands on building services. High humidity for much of the year affects comfort and can cause condensation and mould if fresh air is not handled properly. Salt-laden air corrodes outdoor units and exposed metal near the coast. And the monsoon brings intense rainfall, so storm water drainage needs to be sized for it. We cover this in more detail in <a href="/blog/designing-for-goa-coastal-climate/">designing buildings for Goa&#39;s coastal climate</a>.</p>
<h2>How much does MEP design cost?</h2>
<p>Fees depend on the building&#39;s size, use and complexity, and on whether you need design only or design with BIM coordination and site support. MEP systems typically make up a significant share of total construction cost, so a well-designed system usually saves far more than the design fee through right-sized equipment and fewer changes on site.</p>
<h2>Talk to us</h2>
<p>IMI Design is a young engineering practice in Vasco da Gama. We design <a href="/services/plumbing-design/">plumbing</a>, <a href="/services/fire-protection-design/">fire protection and fire alarm</a>, and <a href="/services/mep-design/">HVAC and electrical</a> systems for buildings in Goa, with every size backed by a calculation. <a href="/contact/">Send us your drawings</a> and we&#39;ll tell you what your project needs.</p>
$imi$, services = array['services/mep-design/','services/plumbing-design/']::text[], updated_at = now()
  where slug = 'what-does-an-mep-consultant-do' and md5(body_md) = '5e285767a6e8f09e90dcf80d23acea18';
update blog_posts set body_md = $imi$Getting a fire NOC in Goa is one of the first hurdles on any larger building approval, and one of the most expensive to get wrong late in a project. This article explains how fire protection requirements are decided, which systems different buildings usually need, and how the fire NOC process fits into design.

> This is a general guide. Requirements depend on the exact height, use, area and occupancy of your building, and authorities may ask for more. Always confirm the requirements for your specific project with a qualified fire protection designer.

## Where the requirements come from

In India, fire protection requirements are set out mainly in **Part 4 (Fire and Life Safety) of the National Building Code of India 2016**, together with relevant IS standards and local regulations. Part 4 classifies buildings by **occupancy**: residential, educational, institutional (such as hospitals), assembly, business, mercantile, industrial, storage and hazardous. It then sets requirements based on occupancy, building height and floor area.

## The main fire protection systems

### Fire extinguishers
Portable extinguishers are required in almost every building other than small private homes. The type depends on the risk: water, foam, CO2 or dry powder.

### Hose reels, wet risers and downcomers
Hose reels give occupants a first-aid firefighting hose on each floor. Taller buildings need **wet risers**: vertical pipes kept charged with water, with landing valves on each floor for the fire brigade.

### Yard hydrants
Larger buildings and campuses need an external hydrant ring main around the building so the fire brigade can connect hoses.

### Automatic sprinklers
Sprinklers discharge water automatically when the heat at a sprinkler head reaches its rated temperature. They are generally required in high-rise buildings, basements used for parking or storage, and larger commercial, assembly, hotel and hospital buildings, depending on the thresholds in Part 4.

### Fire alarm and detection
Smoke and heat detectors, manual call points and sounders warn occupants early. Larger buildings may also need public address or voice evacuation systems.

### Pumps and water storage
All water-based systems need a dedicated **fire water tank** and a **fire pump set**: usually a main electric pump, a diesel standby pump and a jockey pump to keep the system pressurised.

### Smoke control
Some buildings need smoke extraction or staircase pressurisation so escape routes stay clear of smoke.

## Which buildings usually need what?

As a broad guide:

- **Small private villas** generally need very little beyond good electrical design and sensible escape routes, though extinguishers are a good idea.
- **Apartment buildings** need more as they get taller, with wet risers and sprinklers required once the building counts as high-rise under the code.
- **Hotels and resorts** usually need fire alarms throughout and, depending on size and height, sprinklers and hydrants.
- **Hospitals** have some of the strictest requirements because patients may not be able to evacuate themselves.
- **Warehouses and factories** are assessed on what they store or process; high-hazard storage can need high-capacity sprinkler systems.
- **Basements** used for parking or services commonly need sprinklers and ventilation.

## The fire NOC process

For buildings above certain thresholds, approval requires a **No Objection Certificate (NOC)** from the fire department. In Goa this is the Directorate of Fire and Emergency Services. Broadly, the process is:

1. **Design**: the fire protection designer prepares layouts, schematics and calculations, and the architect shows exits, staircases and fire compartments.
2. **Provisional NOC**: drawings are submitted for approval before or during construction.
3. **Installation**: the fire fighting contractor installs systems to the approved design.
4. **Final NOC**: after inspection and testing, the department issues the final NOC needed for occupancy.

Queries from the department are common. Clear, complete drawings make them easier to answer.

## Why fire design should be coordinated early

Sprinkler mains are among the largest pipes in a ceiling void, and sprinkler heads need specific spacing and clearances from beams, lights and ducts. Pump rooms and fire tanks take real space. Designing fire protection late often means lowering ceilings or rerouting other services. Checking sprinkler mains against beams and ducts in section at design stage avoids most of these problems; see [how clash detection saves money](/blog/bim-clash-detection-saves-money/).

## How we can help

IMI Design prepares [fire protection and fire alarm design](/services/fire-protection-design/) and fire NOC drawings for buildings in Goa, such as our recent [basement, shops and six-floor building in Dabolim](/projects/fire-protection-dabolim/). [Contact us](/contact/) with your architectural drawings and we'll confirm what your building needs.$imi$, body_html = $imi$<p>Getting a fire NOC in Goa is one of the first hurdles on any larger building approval, and one of the most expensive to get wrong late in a project. This article explains how fire protection requirements are decided, which systems different buildings usually need, and how the fire NOC process fits into design.</p>
<blockquote>
<p>This is a general guide. Requirements depend on the exact height, use, area and occupancy of your building, and authorities may ask for more. Always confirm the requirements for your specific project with a qualified fire protection designer.</p>
</blockquote>
<h2>Where the requirements come from</h2>
<p>In India, fire protection requirements are set out mainly in <strong>Part 4 (Fire and Life Safety) of the National Building Code of India 2016</strong>, together with relevant IS standards and local regulations. Part 4 classifies buildings by <strong>occupancy</strong>: residential, educational, institutional (such as hospitals), assembly, business, mercantile, industrial, storage and hazardous. It then sets requirements based on occupancy, building height and floor area.</p>
<h2>The main fire protection systems</h2>
<h3>Fire extinguishers</h3>
<p>Portable extinguishers are required in almost every building other than small private homes. The type depends on the risk: water, foam, CO2 or dry powder.</p>
<h3>Hose reels, wet risers and downcomers</h3>
<p>Hose reels give occupants a first-aid firefighting hose on each floor. Taller buildings need <strong>wet risers</strong>: vertical pipes kept charged with water, with landing valves on each floor for the fire brigade.</p>
<h3>Yard hydrants</h3>
<p>Larger buildings and campuses need an external hydrant ring main around the building so the fire brigade can connect hoses.</p>
<h3>Automatic sprinklers</h3>
<p>Sprinklers discharge water automatically when the heat at a sprinkler head reaches its rated temperature. They are generally required in high-rise buildings, basements used for parking or storage, and larger commercial, assembly, hotel and hospital buildings, depending on the thresholds in Part 4.</p>
<h3>Fire alarm and detection</h3>
<p>Smoke and heat detectors, manual call points and sounders warn occupants early. Larger buildings may also need public address or voice evacuation systems.</p>
<h3>Pumps and water storage</h3>
<p>All water-based systems need a dedicated <strong>fire water tank</strong> and a <strong>fire pump set</strong>: usually a main electric pump, a diesel standby pump and a jockey pump to keep the system pressurised.</p>
<h3>Smoke control</h3>
<p>Some buildings need smoke extraction or staircase pressurisation so escape routes stay clear of smoke.</p>
<h2>Which buildings usually need what?</h2>
<p>As a broad guide:</p>
<ul>
<li><strong>Small private villas</strong> generally need very little beyond good electrical design and sensible escape routes, though extinguishers are a good idea.</li>
<li><strong>Apartment buildings</strong> need more as they get taller, with wet risers and sprinklers required once the building counts as high-rise under the code.</li>
<li><strong>Hotels and resorts</strong> usually need fire alarms throughout and, depending on size and height, sprinklers and hydrants.</li>
<li><strong>Hospitals</strong> have some of the strictest requirements because patients may not be able to evacuate themselves.</li>
<li><strong>Warehouses and factories</strong> are assessed on what they store or process; high-hazard storage can need high-capacity sprinkler systems.</li>
<li><strong>Basements</strong> used for parking or services commonly need sprinklers and ventilation.</li>
</ul>
<h2>The fire NOC process</h2>
<p>For buildings above certain thresholds, approval requires a <strong>No Objection Certificate (NOC)</strong> from the fire department. In Goa this is the Directorate of Fire and Emergency Services. Broadly, the process is:</p>
<ol>
<li><strong>Design</strong>: the fire protection designer prepares layouts, schematics and calculations, and the architect shows exits, staircases and fire compartments.</li>
<li><strong>Provisional NOC</strong>: drawings are submitted for approval before or during construction.</li>
<li><strong>Installation</strong>: the fire fighting contractor installs systems to the approved design.</li>
<li><strong>Final NOC</strong>: after inspection and testing, the department issues the final NOC needed for occupancy.</li>
</ol>
<p>Queries from the department are common. Clear, complete drawings make them easier to answer.</p>
<h2>Why fire design should be coordinated early</h2>
<p>Sprinkler mains are among the largest pipes in a ceiling void, and sprinkler heads need specific spacing and clearances from beams, lights and ducts. Pump rooms and fire tanks take real space. Designing fire protection late often means lowering ceilings or rerouting other services. Checking sprinkler mains against beams and ducts in section at design stage avoids most of these problems; see <a href="/blog/bim-clash-detection-saves-money/">how clash detection saves money</a>.</p>
<h2>How we can help</h2>
<p>IMI Design prepares <a href="/services/fire-protection-design/">fire protection and fire alarm design</a> and fire NOC drawings for buildings in Goa, such as our recent <a href="/projects/fire-protection-dabolim/">basement, shops and six-floor building in Dabolim</a>. <a href="/contact/">Contact us</a> with your architectural drawings and we&#39;ll confirm what your building needs.</p>
$imi$, services = array['services/fire-protection-design/','services/mep-design/']::text[], updated_at = now()
  where slug = 'fire-noc-goa-sprinklers-hydrants' and md5(body_md) = 'd87b5b83755e5f2998370fa181d5dc01';
update blog_posts set body_md = $imi$Every contractor has seen it: the duct arrives on site and won't fit under the beam, the drainage pipe has nowhere to fall, the sprinkler main runs straight into a cable tray. Each one means stopped work, redesign, new material and sometimes broken concrete. **BIM clash detection** finds these problems while they are still lines in a model.

## What is a clash?

A clash is any place where two elements of the design conflict. There are three kinds:

- **Hard clashes**: two objects occupy the same space. A pipe passing through a beam, a duct running into a column.
- **Soft clashes (clearance clashes)**: objects don't touch, but don't leave the space needed for insulation, access, maintenance or code clearances. A valve with no room to turn its handle, a sprinkler head too close to a light.
- **Workflow clashes**: sequencing or scheduling conflicts, such as equipment that can't be brought in after walls are built.

On 2D drawings, each consultant's drawing can be correct on its own and still clash with the others. Nobody sees the problem until all the trades meet in the same ceiling.

## How clash detection works

In a BIM workflow, each discipline is modelled in 3D, usually in Autodesk Revit: architecture, structure, HVAC, electrical, plumbing and fire protection. The models are combined, and software checks every element against every other according to rules, such as "sprinkler pipes against structural framing" or "ducts against cable trays with 50 mm clearance".

The raw result can be thousands of clashes, many of them the same problem repeated. The real skill is in **grouping and prioritising** them into issues people can act on.

## A typical coordination cycle

1. **Model**: each discipline is modelled to the agreed level of development (see [LOD in BIM explained](/blog/lod-in-bim-explained/)).
2. **Run tests**: clash tests run between disciplines in a sensible priority order: structure first, then large services (ducts, gravity drainage, sprinkler mains), then smaller ones.
3. **Group and assign**: clashes are grouped by location and cause, and each issue is assigned to the discipline best placed to fix it.
4. **Resolve**: the model is updated. A pipe is lowered, a duct resized, a beam given a sleeve, a route changed.
5. **Re-test and sign off**: the tests run again until the zone is clear, and the coordinated drawings are issued.

## Rules of thumb for resolving clashes

Experienced coordinators follow a few priorities:

- **Gravity systems win.** Drainage needs a continuous fall and can't simply go up and over, so it gets priority in the void.
- **Big beats small.** Ducts and sprinkler mains are hard to reroute. Small pipes and conduits move first.
- **Structure moves last.** Changing structure is possible (a sleeve, a deeper beam elsewhere) but it is the most expensive option, so it's the last resort.
- **Leave access.** Valves, dampers and junction boxes must stay reachable after the ceiling goes up.

## Why it saves money

The cost of fixing a problem rises sharply the later it is found. In the model, moving a pipe takes minutes. On site, the same change can mean:

- idle labour while the problem is resolved,
- new material and wasted old material,
- coring or cutting concrete, with structural checks,
- delays to following trades and to handover,
- variation claims and disputes between contractors.

Clash detection also gives contractors **coordinated services drawings** they can install from with confidence, and accurate quantities from the model for ordering material.

## What you need to start

You don't need full BIM to get some of the benefit. IMI Design produces its drawing packages in AutoCAD, and on our projects we check the critical crossings, such as sprinkler mains under basement beams or drains with enough fall, in sections and isometrics before drawings are issued. See our [fire protection](/services/fire-protection-design/) and [plumbing](/services/plumbing-design/) design, or [send us your drawings](/contact/).$imi$, body_html = $imi$<p>Every contractor has seen it: the duct arrives on site and won&#39;t fit under the beam, the drainage pipe has nowhere to fall, the sprinkler main runs straight into a cable tray. Each one means stopped work, redesign, new material and sometimes broken concrete. <strong>BIM clash detection</strong> finds these problems while they are still lines in a model.</p>
<h2>What is a clash?</h2>
<p>A clash is any place where two elements of the design conflict. There are three kinds:</p>
<ul>
<li><strong>Hard clashes</strong>: two objects occupy the same space. A pipe passing through a beam, a duct running into a column.</li>
<li><strong>Soft clashes (clearance clashes)</strong>: objects don&#39;t touch, but don&#39;t leave the space needed for insulation, access, maintenance or code clearances. A valve with no room to turn its handle, a sprinkler head too close to a light.</li>
<li><strong>Workflow clashes</strong>: sequencing or scheduling conflicts, such as equipment that can&#39;t be brought in after walls are built.</li>
</ul>
<p>On 2D drawings, each consultant&#39;s drawing can be correct on its own and still clash with the others. Nobody sees the problem until all the trades meet in the same ceiling.</p>
<h2>How clash detection works</h2>
<p>In a BIM workflow, each discipline is modelled in 3D, usually in Autodesk Revit: architecture, structure, HVAC, electrical, plumbing and fire protection. The models are combined, and software checks every element against every other according to rules, such as &quot;sprinkler pipes against structural framing&quot; or &quot;ducts against cable trays with 50 mm clearance&quot;.</p>
<p>The raw result can be thousands of clashes, many of them the same problem repeated. The real skill is in <strong>grouping and prioritising</strong> them into issues people can act on.</p>
<h2>A typical coordination cycle</h2>
<ol>
<li><strong>Model</strong>: each discipline is modelled to the agreed level of development (see <a href="/blog/lod-in-bim-explained/">LOD in BIM explained</a>).</li>
<li><strong>Run tests</strong>: clash tests run between disciplines in a sensible priority order: structure first, then large services (ducts, gravity drainage, sprinkler mains), then smaller ones.</li>
<li><strong>Group and assign</strong>: clashes are grouped by location and cause, and each issue is assigned to the discipline best placed to fix it.</li>
<li><strong>Resolve</strong>: the model is updated. A pipe is lowered, a duct resized, a beam given a sleeve, a route changed.</li>
<li><strong>Re-test and sign off</strong>: the tests run again until the zone is clear, and the coordinated drawings are issued.</li>
</ol>
<h2>Rules of thumb for resolving clashes</h2>
<p>Experienced coordinators follow a few priorities:</p>
<ul>
<li><strong>Gravity systems win.</strong> Drainage needs a continuous fall and can&#39;t simply go up and over, so it gets priority in the void.</li>
<li><strong>Big beats small.</strong> Ducts and sprinkler mains are hard to reroute. Small pipes and conduits move first.</li>
<li><strong>Structure moves last.</strong> Changing structure is possible (a sleeve, a deeper beam elsewhere) but it is the most expensive option, so it&#39;s the last resort.</li>
<li><strong>Leave access.</strong> Valves, dampers and junction boxes must stay reachable after the ceiling goes up.</li>
</ul>
<h2>Why it saves money</h2>
<p>The cost of fixing a problem rises sharply the later it is found. In the model, moving a pipe takes minutes. On site, the same change can mean:</p>
<ul>
<li>idle labour while the problem is resolved,</li>
<li>new material and wasted old material,</li>
<li>coring or cutting concrete, with structural checks,</li>
<li>delays to following trades and to handover,</li>
<li>variation claims and disputes between contractors.</li>
</ul>
<p>Clash detection also gives contractors <strong>coordinated services drawings</strong> they can install from with confidence, and accurate quantities from the model for ordering material.</p>
<h2>What you need to start</h2>
<p>You don&#39;t need full BIM to get some of the benefit. IMI Design produces its drawing packages in AutoCAD, and on our projects we check the critical crossings, such as sprinkler mains under basement beams or drains with enough fall, in sections and isometrics before drawings are issued. See our <a href="/services/fire-protection-design/">fire protection</a> and <a href="/services/plumbing-design/">plumbing</a> design, or <a href="/contact/">send us your drawings</a>.</p>
$imi$, services = array['services/mep-design/','services/fire-protection-design/']::text[], updated_at = now()
  where slug = 'bim-clash-detection-saves-money' and md5(body_md) = '136bd99e8acadf22887b4d9e121aff4a';
update blog_posts set body_md = $imi$If you're planning a warehouse, factory or workshop, one of the first structural choices is PEB vs conventional steel building: the choice between a **pre-engineered building (PEB)** and a **conventional steel building**. Both are steel, both can be designed to the same standards, but they suit different projects.

## What is a pre-engineered building?

A PEB is a steel building designed as a complete system and fabricated in a factory. Its main frames are usually **tapered built-up sections**: plates welded into I-sections whose depth varies along the member, deeper where bending is greatest and shallower elsewhere. Secondary members (purlins and girts) are usually cold-formed Z or C sections, and the roof and walls are clad in profiled metal sheeting.

On site, the parts are bolted together. Little welding happens on site, which makes erection fast.

## What is a conventional steel building?

A conventional steel building uses **standard hot-rolled sections** (I-beams, channels, angles and hollow sections) from steel mills, cut and connected to suit the design. Members have a constant section along their length, so some steel is not working hard in every part of the member.

## How they compare

| Factor | PEB | Conventional steel |
|---|---|---|
| Steel weight | Usually lighter for large clear spans, because tapered members follow the forces | Heavier for the same span, as standard sections can't be tapered |
| Design and fabrication | Designed and fabricated as a system, typically by a PEB supplier or to their system | Designed by a structural engineer and fabricated by a local fabricator |
| Erection speed | Fast: mostly bolted | Slower: often more site welding |
| Clear spans | Very efficient for large clear spans | Efficient for smaller spans and irregular shapes |
| Flexibility | Best for regular, rectangular buildings | Better for irregular shapes, heavy loads and complex structures |
| Future changes | Extensions are easiest if planned for at design stage | Easier to modify and add to locally |

## When PEB makes sense

- Warehouses, logistics sheds and cold stores with large clear spans
- Factories and workshops with regular grids
- Buildings with overhead cranes of moderate capacity
- Projects where speed of construction matters

## When conventional steel makes sense

- Smaller buildings, where the PEB system advantage is small
- Irregular plans or roofs
- Very heavy loads, heavy cranes or industrial platforms
- Mezzanines and structures inside existing buildings
- Buildings that will be modified frequently

## Decisions to make early

Whichever you choose, decide these at the start, because they drive the structure:

1. **Clear span and bay spacing**: wider spans cost more steel; closer columns may get in the way of operations.
2. **Eave height**: set by racking, cranes, ventilation and natural light.
3. **Cranes**: capacity, span and duty class change the frames and foundations significantly.
4. **Mezzanines and roof loads**: solar panels, roof equipment and future mezzanines must be designed in from day one.
5. **Future extension**: an end wall designed to be extended saves money later.
6. **Corrosion protection**: near the coast this matters a great deal; see [designing for Goa's coastal climate](/blog/designing-for-goa-coastal-climate/).

## Comparing costs fairly

When you compare quotations, compare like with like. A PEB price usually includes design, fabrication, supply and erection of the steel and sheeting, while a conventional steel price may cover fabrication and erection only, with design and roofing separate. Ask every bidder for the steel tonnage, the sheeting specification and thickness, the paint system, and what is excluded, such as foundations, anchor bolts, gutters and skylights. A lower price with lighter sheeting or a basic paint system can cost more over the building's life, especially near the coast.

## Design to fabrication

IMI Design doesn't design steel structures. We design the services that go into these buildings: [fire protection](/services/fire-protection-design/) and [plumbing](/services/plumbing-design/), sized for the building's use and coordinated with the frame the structural engineer has designed. [Tell us about your building](/contact/).$imi$, body_html = $imi$<p>If you&#39;re planning a warehouse, factory or workshop, one of the first structural choices is PEB vs conventional steel building: the choice between a <strong>pre-engineered building (PEB)</strong> and a <strong>conventional steel building</strong>. Both are steel, both can be designed to the same standards, but they suit different projects.</p>
<h2>What is a pre-engineered building?</h2>
<p>A PEB is a steel building designed as a complete system and fabricated in a factory. Its main frames are usually <strong>tapered built-up sections</strong>: plates welded into I-sections whose depth varies along the member, deeper where bending is greatest and shallower elsewhere. Secondary members (purlins and girts) are usually cold-formed Z or C sections, and the roof and walls are clad in profiled metal sheeting.</p>
<p>On site, the parts are bolted together. Little welding happens on site, which makes erection fast.</p>
<h2>What is a conventional steel building?</h2>
<p>A conventional steel building uses <strong>standard hot-rolled sections</strong> (I-beams, channels, angles and hollow sections) from steel mills, cut and connected to suit the design. Members have a constant section along their length, so some steel is not working hard in every part of the member.</p>
<h2>How they compare</h2>
<table>
<thead>
<tr>
<th>Factor</th>
<th>PEB</th>
<th>Conventional steel</th>
</tr>
</thead>
<tbody><tr>
<td>Steel weight</td>
<td>Usually lighter for large clear spans, because tapered members follow the forces</td>
<td>Heavier for the same span, as standard sections can&#39;t be tapered</td>
</tr>
<tr>
<td>Design and fabrication</td>
<td>Designed and fabricated as a system, typically by a PEB supplier or to their system</td>
<td>Designed by a structural engineer and fabricated by a local fabricator</td>
</tr>
<tr>
<td>Erection speed</td>
<td>Fast: mostly bolted</td>
<td>Slower: often more site welding</td>
</tr>
<tr>
<td>Clear spans</td>
<td>Very efficient for large clear spans</td>
<td>Efficient for smaller spans and irregular shapes</td>
</tr>
<tr>
<td>Flexibility</td>
<td>Best for regular, rectangular buildings</td>
<td>Better for irregular shapes, heavy loads and complex structures</td>
</tr>
<tr>
<td>Future changes</td>
<td>Extensions are easiest if planned for at design stage</td>
<td>Easier to modify and add to locally</td>
</tr>
</tbody></table>
<h2>When PEB makes sense</h2>
<ul>
<li>Warehouses, logistics sheds and cold stores with large clear spans</li>
<li>Factories and workshops with regular grids</li>
<li>Buildings with overhead cranes of moderate capacity</li>
<li>Projects where speed of construction matters</li>
</ul>
<h2>When conventional steel makes sense</h2>
<ul>
<li>Smaller buildings, where the PEB system advantage is small</li>
<li>Irregular plans or roofs</li>
<li>Very heavy loads, heavy cranes or industrial platforms</li>
<li>Mezzanines and structures inside existing buildings</li>
<li>Buildings that will be modified frequently</li>
</ul>
<h2>Decisions to make early</h2>
<p>Whichever you choose, decide these at the start, because they drive the structure:</p>
<ol>
<li><strong>Clear span and bay spacing</strong>: wider spans cost more steel; closer columns may get in the way of operations.</li>
<li><strong>Eave height</strong>: set by racking, cranes, ventilation and natural light.</li>
<li><strong>Cranes</strong>: capacity, span and duty class change the frames and foundations significantly.</li>
<li><strong>Mezzanines and roof loads</strong>: solar panels, roof equipment and future mezzanines must be designed in from day one.</li>
<li><strong>Future extension</strong>: an end wall designed to be extended saves money later.</li>
<li><strong>Corrosion protection</strong>: near the coast this matters a great deal; see <a href="/blog/designing-for-goa-coastal-climate/">designing for Goa&#39;s coastal climate</a>.</li>
</ol>
<h2>Comparing costs fairly</h2>
<p>When you compare quotations, compare like with like. A PEB price usually includes design, fabrication, supply and erection of the steel and sheeting, while a conventional steel price may cover fabrication and erection only, with design and roofing separate. Ask every bidder for the steel tonnage, the sheeting specification and thickness, the paint system, and what is excluded, such as foundations, anchor bolts, gutters and skylights. A lower price with lighter sheeting or a basic paint system can cost more over the building&#39;s life, especially near the coast.</p>
<h2>Design to fabrication</h2>
<p>IMI Design doesn&#39;t design steel structures. We design the services that go into these buildings: <a href="/services/fire-protection-design/">fire protection</a> and <a href="/services/plumbing-design/">plumbing</a>, sized for the building&#39;s use and coordinated with the frame the structural engineer has designed. <a href="/contact/">Tell us about your building</a>.</p>
$imi$, services = array['services/fire-protection-design/','services/mep-design/']::text[], updated_at = now()
  where slug = 'peb-vs-conventional-steel-buildings' and md5(body_md) = 'e53e5936189739098bc700a358ab91bb';
update blog_posts set body_md = $imi$Goa is a wonderful place to build and a demanding one, because Goa's coastal climate is hard on buildings. Much of the state is within a short distance of the sea, humidity stays high for much of the year, and the monsoon delivers very heavy rain in a few months. Buildings that ignore this age quickly: rusting steel, spalling concrete, mouldy walls and overwhelmed drains. Here is what good design does about it.

## 1. Salt air and corrosion

Sea breezes carry salt particles inland. Salt on steel or on reinforcement inside concrete accelerates corrosion.

**Concrete structures**
- Choose the **exposure condition** in IS 456 that matches the site. Coastal sites usually need a more severe exposure class than inland ones, which means higher minimum cement content, lower water-cement ratio and greater concrete cover to the reinforcement.
- Specify adequate **cover** and make sure it's achieved on site with proper cover blocks. Most reinforcement corrosion starts where cover is thin.
- Consider **corrosion-resistant reinforcement** or protective coatings for highly exposed elements such as balconies, parapets and structures facing the sea.

**Steel structures and PEB**
- Specify a proper **surface preparation and paint system** for the exposure, or galvanising where appropriate.
- Detail connections so water drains away instead of collecting in pockets and crevices.
- Use suitable fasteners and avoid contact between dissimilar metals.

**MEP equipment**
- Outdoor units, cable trays and exposed pipework near the coast should have **anti-corrosion coatings** or suitable materials.
- Plan maintenance access: equipment that can be reached gets cleaned and repainted.

## 2. Humidity and comfort

High humidity makes a room feel warmer than the thermometer says and encourages mould and musty smells, especially in homes that are closed for months, a common situation with holiday villas.

- **Size air conditioning for latent load**, not just temperature. Systems that cool quickly but don't remove moisture leave rooms cold and clammy.
- Consider **dehumidification** for closed-up villas, wardrobes, server rooms and storage.
- Provide controlled **fresh air**, especially in hotels and offices. Fresh air brings moisture in, so it needs to be treated.
- Insulate chilled water and refrigerant pipes properly to avoid **condensation drips** onto ceilings.

Our article on [HVAC options for villas and hotels in Goa](/blog/hvac-options-villas-hotels-goa/) goes into system choices in more detail.

## 3. Monsoon rain and wind

The monsoon brings intense rain and strong winds, especially near the coast and on exposed hillsides.

- **Storm water drainage** should be sized for monsoon intensity, with enough outlets, gutters and downpipes, and overflow paths for when outlets block.
- **Roofs and terraces** need positive falls, proper waterproofing and protected upstands at every penetration.
- **Wind loads** to IS 875 Part 3 matter for light roofs, PEB cladding, canopies and solar panels, where uplift is often the critical case.
- **Basements and lift pits** need careful waterproofing and, where water tables rise in the monsoon, dewatering provisions.
- **Electrical installations** should keep main panels and meter rooms above flood levels and protect outdoor equipment from driving rain.

## 4. Earthquake design

Goa lies in seismic zone III under IS 1893. Buildings must be designed for earthquake forces, and RCC frames should follow the ductile detailing requirements of IS 13920. This affects column sizes, reinforcement detailing at joints, and how infill walls and staircases are treated.

## 5. Soil and foundations

Ground conditions vary a lot across Goa, from laterite plateaus to soft soils in low-lying and reclaimed areas near rivers and the coast. A **soil investigation** before structural design is money well spent; it decides between isolated footings, rafts and piles.

## Designing it in from the start

None of these measures are expensive when they are part of the design. They become expensive when they are added after problems appear. IMI Design designs [plumbing](/services/plumbing-design/), [fire protection](/services/fire-protection-design/) and [roads and utilities for plotted developments](/services/infrastructure-design/) with Goa's conditions in mind, from our office in Vasco da Gama. [Get in touch](/contact/) to discuss your project.$imi$, body_html = $imi$<p>Goa is a wonderful place to build and a demanding one, because Goa&#39;s coastal climate is hard on buildings. Much of the state is within a short distance of the sea, humidity stays high for much of the year, and the monsoon delivers very heavy rain in a few months. Buildings that ignore this age quickly: rusting steel, spalling concrete, mouldy walls and overwhelmed drains. Here is what good design does about it.</p>
<h2>1. Salt air and corrosion</h2>
<p>Sea breezes carry salt particles inland. Salt on steel or on reinforcement inside concrete accelerates corrosion.</p>
<p><strong>Concrete structures</strong></p>
<ul>
<li>Choose the <strong>exposure condition</strong> in IS 456 that matches the site. Coastal sites usually need a more severe exposure class than inland ones, which means higher minimum cement content, lower water-cement ratio and greater concrete cover to the reinforcement.</li>
<li>Specify adequate <strong>cover</strong> and make sure it&#39;s achieved on site with proper cover blocks. Most reinforcement corrosion starts where cover is thin.</li>
<li>Consider <strong>corrosion-resistant reinforcement</strong> or protective coatings for highly exposed elements such as balconies, parapets and structures facing the sea.</li>
</ul>
<p><strong>Steel structures and PEB</strong></p>
<ul>
<li>Specify a proper <strong>surface preparation and paint system</strong> for the exposure, or galvanising where appropriate.</li>
<li>Detail connections so water drains away instead of collecting in pockets and crevices.</li>
<li>Use suitable fasteners and avoid contact between dissimilar metals.</li>
</ul>
<p><strong>MEP equipment</strong></p>
<ul>
<li>Outdoor units, cable trays and exposed pipework near the coast should have <strong>anti-corrosion coatings</strong> or suitable materials.</li>
<li>Plan maintenance access: equipment that can be reached gets cleaned and repainted.</li>
</ul>
<h2>2. Humidity and comfort</h2>
<p>High humidity makes a room feel warmer than the thermometer says and encourages mould and musty smells, especially in homes that are closed for months, a common situation with holiday villas.</p>
<ul>
<li><strong>Size air conditioning for latent load</strong>, not just temperature. Systems that cool quickly but don&#39;t remove moisture leave rooms cold and clammy.</li>
<li>Consider <strong>dehumidification</strong> for closed-up villas, wardrobes, server rooms and storage.</li>
<li>Provide controlled <strong>fresh air</strong>, especially in hotels and offices. Fresh air brings moisture in, so it needs to be treated.</li>
<li>Insulate chilled water and refrigerant pipes properly to avoid <strong>condensation drips</strong> onto ceilings.</li>
</ul>
<p>Our article on <a href="/blog/hvac-options-villas-hotels-goa/">HVAC options for villas and hotels in Goa</a> goes into system choices in more detail.</p>
<h2>3. Monsoon rain and wind</h2>
<p>The monsoon brings intense rain and strong winds, especially near the coast and on exposed hillsides.</p>
<ul>
<li><strong>Storm water drainage</strong> should be sized for monsoon intensity, with enough outlets, gutters and downpipes, and overflow paths for when outlets block.</li>
<li><strong>Roofs and terraces</strong> need positive falls, proper waterproofing and protected upstands at every penetration.</li>
<li><strong>Wind loads</strong> to IS 875 Part 3 matter for light roofs, PEB cladding, canopies and solar panels, where uplift is often the critical case.</li>
<li><strong>Basements and lift pits</strong> need careful waterproofing and, where water tables rise in the monsoon, dewatering provisions.</li>
<li><strong>Electrical installations</strong> should keep main panels and meter rooms above flood levels and protect outdoor equipment from driving rain.</li>
</ul>
<h2>4. Earthquake design</h2>
<p>Goa lies in seismic zone III under IS 1893. Buildings must be designed for earthquake forces, and RCC frames should follow the ductile detailing requirements of IS 13920. This affects column sizes, reinforcement detailing at joints, and how infill walls and staircases are treated.</p>
<h2>5. Soil and foundations</h2>
<p>Ground conditions vary a lot across Goa, from laterite plateaus to soft soils in low-lying and reclaimed areas near rivers and the coast. A <strong>soil investigation</strong> before structural design is money well spent; it decides between isolated footings, rafts and piles.</p>
<h2>Designing it in from the start</h2>
<p>None of these measures are expensive when they are part of the design. They become expensive when they are added after problems appear. IMI Design designs <a href="/services/plumbing-design/">plumbing</a>, <a href="/services/fire-protection-design/">fire protection</a> and <a href="/services/infrastructure-design/">roads and utilities for plotted developments</a> with Goa&#39;s conditions in mind, from our office in Vasco da Gama. <a href="/contact/">Get in touch</a> to discuss your project.</p>
$imi$, services = array['services/plumbing-design/','services/mep-design/','services/infrastructure-design/']::text[], updated_at = now()
  where slug = 'designing-for-goa-coastal-climate' and md5(body_md) = '33c010f4791c221ae78dca7b67b1b128';
update blog_posts set body_md = $imi$When you ask for BIM services, one of the first questions is about LOD in BIM: **what LOD do you need?** Getting this right controls cost, effort and what the model can be used for. Model too little and the model can't support coordination; model too much and you pay for detail nobody uses.

## Level of Development, not level of detail

LOD stands for **Level of Development**. It describes how far an element in the model has been developed, meaning both how detailed its geometry is and how reliable its information is. The widely used definitions come from the BIMForum LOD Specification.

The key idea: LOD applies to **each element**, not to the whole model. A model at "LOD 350" overall may have some elements at LOD 300 and others at LOD 400.

## The levels

### LOD 100: concept
The element is shown as a symbol or a general mass. Useful for early studies of area and volume. Rarely used for engineering deliverables.

### LOD 200: approximate geometry
Elements are modelled as generic placeholders with approximate size, shape, location and orientation. For example, an air handling unit as a box of roughly the right size. **Use:** schematic design, early space planning, rough quantities.

### LOD 300: precise geometry
Elements are modelled with accurate size, shape, location and orientation, as they would appear on construction documents. **Use:** design development and construction drawings, reliable quantities.

### LOD 350: coordination
LOD 300 plus the **interfaces with other systems**: supports, hangers, connections, clearances and access zones. This is the level needed for meaningful [clash detection](/blog/bim-clash-detection-saves-money/), because many real clashes are with supports and clearance zones, not the pipe itself. **Use:** MEP coordination and coordinated services drawings.

### LOD 400: fabrication
Elements are modelled with enough detail and accuracy to be fabricated and installed: exact fittings, connections and assembly information. **Use:** shop drawings, prefabrication, steel fabrication (for example from Tekla models), ductwork fabrication.

### LOD 500: as-built
Elements are verified against what was actually installed on site. The term is used for field-verified models handed over for operation and maintenance. **Use:** facility management, future renovations.

## Which LOD at which stage?

| Project stage | Typical LOD |
|---|---|
| Concept / schematic design | 200 |
| Design development | 300 |
| Construction drawings | 300 |
| MEP coordination | 350 |
| Shop drawings and fabrication | 400 |
| Handover / facility management | 500 |

## How to specify LOD in your BIM scope

A clear scope avoids arguments later. Include:

1. **A model element table** listing element categories (walls, beams, ducts, pipes, cable trays, equipment) with the required LOD at each stage.
2. **Information requirements**: which parameters each element must carry, such as system name, size, material or equipment tag.
3. **Minimum sizes to model**: for instance, pipes and conduits below a certain diameter may be excluded from coordination.
4. **Deliverables**: native files (RVT), IFC exports, drawings and clash reports, and the software version.

## Common mistakes when specifying LOD

- **Asking for LOD 400 everywhere.** Fabrication detail for every element costs a lot and slows the model down. Ask for it only where something will actually be fabricated from the model, such as steelwork or ductwork.
- **Not saying what information is needed.** Geometry alone is not enough; if you want schedules or facility management data, list the parameters.
- **Ignoring supports and clearances.** A model at LOD 300 can look clash-free while hangers, insulation and access zones still collide on site. Coordination needs LOD 350.
- **Calling a design model "as-built".** LOD 500 means checked against site. Without a site survey, it's still a design model.

## In short

Set the LOD per element and per stage, in writing, before modelling starts. Asking for LOD 400 everywhere wastes money; asking for LOD 200 where services must be coordinated leaves the clashes for site. Look up related terms in our [glossary](/glossary/).$imi$, body_html = $imi$<p>When you ask for BIM services, one of the first questions is about LOD in BIM: <strong>what LOD do you need?</strong> Getting this right controls cost, effort and what the model can be used for. Model too little and the model can&#39;t support coordination; model too much and you pay for detail nobody uses.</p>
<h2>Level of Development, not level of detail</h2>
<p>LOD stands for <strong>Level of Development</strong>. It describes how far an element in the model has been developed, meaning both how detailed its geometry is and how reliable its information is. The widely used definitions come from the BIMForum LOD Specification.</p>
<p>The key idea: LOD applies to <strong>each element</strong>, not to the whole model. A model at &quot;LOD 350&quot; overall may have some elements at LOD 300 and others at LOD 400.</p>
<h2>The levels</h2>
<h3>LOD 100: concept</h3>
<p>The element is shown as a symbol or a general mass. Useful for early studies of area and volume. Rarely used for engineering deliverables.</p>
<h3>LOD 200: approximate geometry</h3>
<p>Elements are modelled as generic placeholders with approximate size, shape, location and orientation. For example, an air handling unit as a box of roughly the right size. <strong>Use:</strong> schematic design, early space planning, rough quantities.</p>
<h3>LOD 300: precise geometry</h3>
<p>Elements are modelled with accurate size, shape, location and orientation, as they would appear on construction documents. <strong>Use:</strong> design development and construction drawings, reliable quantities.</p>
<h3>LOD 350: coordination</h3>
<p>LOD 300 plus the <strong>interfaces with other systems</strong>: supports, hangers, connections, clearances and access zones. This is the level needed for meaningful <a href="/blog/bim-clash-detection-saves-money/">clash detection</a>, because many real clashes are with supports and clearance zones, not the pipe itself. <strong>Use:</strong> MEP coordination and coordinated services drawings.</p>
<h3>LOD 400: fabrication</h3>
<p>Elements are modelled with enough detail and accuracy to be fabricated and installed: exact fittings, connections and assembly information. <strong>Use:</strong> shop drawings, prefabrication, steel fabrication (for example from Tekla models), ductwork fabrication.</p>
<h3>LOD 500: as-built</h3>
<p>Elements are verified against what was actually installed on site. The term is used for field-verified models handed over for operation and maintenance. <strong>Use:</strong> facility management, future renovations.</p>
<h2>Which LOD at which stage?</h2>
<table>
<thead>
<tr>
<th>Project stage</th>
<th>Typical LOD</th>
</tr>
</thead>
<tbody><tr>
<td>Concept / schematic design</td>
<td>200</td>
</tr>
<tr>
<td>Design development</td>
<td>300</td>
</tr>
<tr>
<td>Construction drawings</td>
<td>300</td>
</tr>
<tr>
<td>MEP coordination</td>
<td>350</td>
</tr>
<tr>
<td>Shop drawings and fabrication</td>
<td>400</td>
</tr>
<tr>
<td>Handover / facility management</td>
<td>500</td>
</tr>
</tbody></table>
<h2>How to specify LOD in your BIM scope</h2>
<p>A clear scope avoids arguments later. Include:</p>
<ol>
<li><strong>A model element table</strong> listing element categories (walls, beams, ducts, pipes, cable trays, equipment) with the required LOD at each stage.</li>
<li><strong>Information requirements</strong>: which parameters each element must carry, such as system name, size, material or equipment tag.</li>
<li><strong>Minimum sizes to model</strong>: for instance, pipes and conduits below a certain diameter may be excluded from coordination.</li>
<li><strong>Deliverables</strong>: native files (RVT), IFC exports, drawings and clash reports, and the software version.</li>
</ol>
<h2>Common mistakes when specifying LOD</h2>
<ul>
<li><strong>Asking for LOD 400 everywhere.</strong> Fabrication detail for every element costs a lot and slows the model down. Ask for it only where something will actually be fabricated from the model, such as steelwork or ductwork.</li>
<li><strong>Not saying what information is needed.</strong> Geometry alone is not enough; if you want schedules or facility management data, list the parameters.</li>
<li><strong>Ignoring supports and clearances.</strong> A model at LOD 300 can look clash-free while hangers, insulation and access zones still collide on site. Coordination needs LOD 350.</li>
<li><strong>Calling a design model &quot;as-built&quot;.</strong> LOD 500 means checked against site. Without a site survey, it&#39;s still a design model.</li>
</ul>
<h2>In short</h2>
<p>Set the LOD per element and per stage, in writing, before modelling starts. Asking for LOD 400 everywhere wastes money; asking for LOD 200 where services must be coordinated leaves the clashes for site. Look up related terms in our <a href="/glossary/">glossary</a>.</p>
$imi$, services = array['services/mep-design/']::text[], updated_at = now()
  where slug = 'lod-in-bim-explained' and md5(body_md) = '5b92006677fe1cc5495c0791e3ae47a0';
update blog_posts set body_md = $imi$On many projects structural and MEP design happen one after the other: the structure is designed first and the services are fitted in afterwards. It feels efficient: the structural drawings are needed early for approvals and the foundation work. But it is one of the most common causes of cost overruns, lowered ceilings and late changes. Here's why, and what to coordinate instead.

## What goes wrong when design is sequential

When the structural engineer finishes before the MEP design starts, the services team inherits a fixed frame. Typical results:

- **Ceilings drop.** Deep beams leave too little space for ducts and pipes to cross, so the ceiling is lowered or services are boxed in.
- **Beams get cut.** Holes are cored through beams on site to pass pipes, which needs structural checks and sometimes strengthening.
- **Shafts are too small or in the wrong place.** Risers end up running through rooms, or shafts are enlarged after the slab is cast.
- **Plant has nowhere to go.** Chillers, pumps, tanks and transformers are heavy; if the structure didn't allow for their loads and access, they're squeezed in late.
- **Drainage can't fall.** Gravity pipes need continuous slope; a beam in the wrong place can make a toilet layout unworkable.

## Five things to coordinate early

### 1. Floor-to-floor height
Agree the **depth of the ceiling void** at the start: beam depth plus the largest service crossing under it, plus insulation, supports and installation clearance. This one number drives the building height and façade.

### 2. Beam layout and depth
Where large ducts or sprinkler mains must cross, beams can sometimes be made shallower, moved, or given **planned sleeves** in the zones where openings do the least harm. Planned openings, detailed by the structural engineer with extra reinforcement, are far better than holes cored later.

### 3. Shafts and risers
Locate vertical shafts early, sized for every system that will use them (HVAC, plumbing, drainage, electrical, fire), with space for future additions and maintenance. Shafts affect slab design and must be kept clear of main beams.

### 4. Plant rooms and heavy equipment
Identify plant locations and **equipment loads** early: water tanks, fire tanks, pump rooms, transformers, generators, rooftop units and solar panels. The structure must carry them, and there must be a route to bring them in and replace them later.

### 5. Openings, embedments and earthing
Floor and wall openings, cast-in sleeves, embedded conduits and foundation earthing all need to be on the structural drawings before concrete is poured.

## A checklist for your first design meeting

Bring the architect, structural engineer and MEP engineer together before the structural scheme is frozen, and agree:

- the ceiling void depth for each floor type,
- the zones where beams can and cannot take openings,
- the size and location of every shaft,
- plant room sizes, locations and equipment loads,
- who models what, and when the combined model will be checked.

Write the answers down and issue them with the design basis. A one-page record of these decisions prevents weeks of rework later.

## How BIM makes coordination practical

Coordinating all of this on 2D drawings is possible but slow and error-prone. In a shared **BIM model**, the structure and every service sit in the same 3D space, so conflicts become visible immediately and can be checked automatically through [clash detection](/blog/bim-clash-detection-saves-money/). The coordinated model then produces consistent structural and services drawings.

## One team, fewer gaps

Coordination is easiest when structural and MEP design are done by the same team, or by teams working in the same model from the start. At IMI Design we design the [plumbing](/services/plumbing-design/), [fire protection](/services/fire-protection-design/) and other [building services](/services/mep-design/), and we ask for the structural drawings at the start, so sleeves, shafts and pipe routes are planned around the beams rather than through them. [Talk to us](/contact/) about your next project.$imi$, body_html = $imi$<p>On many projects structural and MEP design happen one after the other: the structure is designed first and the services are fitted in afterwards. It feels efficient: the structural drawings are needed early for approvals and the foundation work. But it is one of the most common causes of cost overruns, lowered ceilings and late changes. Here&#39;s why, and what to coordinate instead.</p>
<h2>What goes wrong when design is sequential</h2>
<p>When the structural engineer finishes before the MEP design starts, the services team inherits a fixed frame. Typical results:</p>
<ul>
<li><strong>Ceilings drop.</strong> Deep beams leave too little space for ducts and pipes to cross, so the ceiling is lowered or services are boxed in.</li>
<li><strong>Beams get cut.</strong> Holes are cored through beams on site to pass pipes, which needs structural checks and sometimes strengthening.</li>
<li><strong>Shafts are too small or in the wrong place.</strong> Risers end up running through rooms, or shafts are enlarged after the slab is cast.</li>
<li><strong>Plant has nowhere to go.</strong> Chillers, pumps, tanks and transformers are heavy; if the structure didn&#39;t allow for their loads and access, they&#39;re squeezed in late.</li>
<li><strong>Drainage can&#39;t fall.</strong> Gravity pipes need continuous slope; a beam in the wrong place can make a toilet layout unworkable.</li>
</ul>
<h2>Five things to coordinate early</h2>
<h3>1. Floor-to-floor height</h3>
<p>Agree the <strong>depth of the ceiling void</strong> at the start: beam depth plus the largest service crossing under it, plus insulation, supports and installation clearance. This one number drives the building height and façade.</p>
<h3>2. Beam layout and depth</h3>
<p>Where large ducts or sprinkler mains must cross, beams can sometimes be made shallower, moved, or given <strong>planned sleeves</strong> in the zones where openings do the least harm. Planned openings, detailed by the structural engineer with extra reinforcement, are far better than holes cored later.</p>
<h3>3. Shafts and risers</h3>
<p>Locate vertical shafts early, sized for every system that will use them (HVAC, plumbing, drainage, electrical, fire), with space for future additions and maintenance. Shafts affect slab design and must be kept clear of main beams.</p>
<h3>4. Plant rooms and heavy equipment</h3>
<p>Identify plant locations and <strong>equipment loads</strong> early: water tanks, fire tanks, pump rooms, transformers, generators, rooftop units and solar panels. The structure must carry them, and there must be a route to bring them in and replace them later.</p>
<h3>5. Openings, embedments and earthing</h3>
<p>Floor and wall openings, cast-in sleeves, embedded conduits and foundation earthing all need to be on the structural drawings before concrete is poured.</p>
<h2>A checklist for your first design meeting</h2>
<p>Bring the architect, structural engineer and MEP engineer together before the structural scheme is frozen, and agree:</p>
<ul>
<li>the ceiling void depth for each floor type,</li>
<li>the zones where beams can and cannot take openings,</li>
<li>the size and location of every shaft,</li>
<li>plant room sizes, locations and equipment loads,</li>
<li>who models what, and when the combined model will be checked.</li>
</ul>
<p>Write the answers down and issue them with the design basis. A one-page record of these decisions prevents weeks of rework later.</p>
<h2>How BIM makes coordination practical</h2>
<p>Coordinating all of this on 2D drawings is possible but slow and error-prone. In a shared <strong>BIM model</strong>, the structure and every service sit in the same 3D space, so conflicts become visible immediately and can be checked automatically through <a href="/blog/bim-clash-detection-saves-money/">clash detection</a>. The coordinated model then produces consistent structural and services drawings.</p>
<h2>One team, fewer gaps</h2>
<p>Coordination is easiest when structural and MEP design are done by the same team, or by teams working in the same model from the start. At IMI Design we design the <a href="/services/plumbing-design/">plumbing</a>, <a href="/services/fire-protection-design/">fire protection</a> and other <a href="/services/mep-design/">building services</a>, and we ask for the structural drawings at the start, so sleeves, shafts and pipe routes are planned around the beams rather than through them. <a href="/contact/">Talk to us</a> about your next project.</p>
$imi$, services = array['services/mep-design/','services/plumbing-design/','services/fire-protection-design/']::text[], updated_at = now()
  where slug = 'coordinate-structural-and-mep-design-early' and md5(body_md) = '09ae9334a5e2a7ce8e2abbb9bfde24ad';
update blog_posts set body_md = $imi$Choosing HVAC for villas and hotels in Goa matters: air conditioning is often the largest single item in the electrical load of a Goa villa or hotel, and the system you choose affects comfort, running costs, maintenance and even the look of the building. Here's how the three common options compare.

## The three main options

### Split air conditioners
Each room has an indoor unit connected to its own outdoor unit. Variants include wall-mounted, ceiling cassette and ducted splits.

- **Good for:** small villas, independent rooms, simple projects.
- **Pros:** low initial cost, simple to install and repair, each room independent.
- **Cons:** many outdoor units to place and hide, limited fresh air handling, harder to control centrally.

### VRF / VRV systems
Variable Refrigerant Flow systems connect many indoor units to one or a few outdoor units through refrigerant piping. The outdoor unit varies its output to match demand.

- **Good for:** large villas, boutique hotels, offices and apartments with many rooms.
- **Pros:** good part-load efficiency, fewer outdoor units, central controls, some systems can recover heat between zones.
- **Cons:** higher initial cost, long refrigerant pipe runs need careful design and installation, leak detection matters in small rooms.

### Chilled water systems
A central chiller plant produces chilled water, which is pumped to fan coil units and air handling units around the building.

- **Good for:** large hotels, resorts with central plant, hospitals and large commercial buildings.
- **Pros:** efficient at scale, long life, water instead of refrigerant in occupied areas, excellent for treating fresh air centrally.
- **Cons:** highest initial cost, needs a plant room, pumps and maintenance staff.

## Quick comparison

| Factor | Split | VRF | Chilled water |
|---|---|---|---|
| Typical scale | Small | Small to large | Large |
| Initial cost | Lowest | Medium | Highest |
| Efficiency at part load | Varies by model | Good | Good at scale |
| Fresh air treatment | Limited | Needs separate units | Excellent through AHUs |
| Plant space | Outdoor units only | Few outdoor units | Plant room, cooling equipment, pumps |
| Maintenance | Simple, many units | Specialist | Specialist, central |

## Goa-specific points

**Humidity matters as much as temperature.** In Goa's humid months, a system that only lowers temperature leaves rooms cold and clammy. Size for the **latent load**, consider dedicated dehumidification for villas that are closed for long periods, and treat fresh air before it enters rooms.

**Fresh air in hotels.** Guest rooms need fresh air and bathroom exhaust. A dedicated fresh air unit that pre-cools and dries outside air often improves comfort more than bigger room units would.

**Outdoor units near the sea.** Specify anti-corrosion coatings on coastal sites and plan locations with maintenance access and good airflow, away from where hot discharge air is drawn back in.

**Occupancy patterns.** Holiday villas and seasonal resorts run at low occupancy for parts of the year. Systems with good part-load efficiency and zone control cut running costs in those months.

**Noise and appearance.** Outdoor units on villa façades and hotel rooftops need screening and acoustic care, especially near bedrooms and pools.

More on building for local conditions in [designing for Goa's coastal climate](/blog/designing-for-goa-coastal-climate/).

## Running costs over the years

The cheapest system to buy is rarely the cheapest to own. When comparing options, ask for the expected annual electricity use at your actual occupancy, the maintenance contract cost, and the expected life of the main equipment. For a resort that runs all year, a more efficient system can repay its higher price within a few years; for a villa used a few months a year, simplicity and low standby losses may matter more.

## Start with a heat load calculation

Whatever system you're leaning towards, the right answer starts with a room-by-room **heat load calculation** based on orientation, glazing, occupancy, equipment and fresh air. It prevents both undersizing (uncomfortable rooms) and oversizing (wasted capital and electricity).

IMI Design's engineers design [HVAC and electrical systems](/services/mep-design/) alongside our plumbing and fire protection work, to NBC 2016 and ASHRAE guidance. [Send us your plans](/contact/) for advice on the right system.$imi$, body_html = $imi$<p>Choosing HVAC for villas and hotels in Goa matters: air conditioning is often the largest single item in the electrical load of a Goa villa or hotel, and the system you choose affects comfort, running costs, maintenance and even the look of the building. Here&#39;s how the three common options compare.</p>
<h2>The three main options</h2>
<h3>Split air conditioners</h3>
<p>Each room has an indoor unit connected to its own outdoor unit. Variants include wall-mounted, ceiling cassette and ducted splits.</p>
<ul>
<li><strong>Good for:</strong> small villas, independent rooms, simple projects.</li>
<li><strong>Pros:</strong> low initial cost, simple to install and repair, each room independent.</li>
<li><strong>Cons:</strong> many outdoor units to place and hide, limited fresh air handling, harder to control centrally.</li>
</ul>
<h3>VRF / VRV systems</h3>
<p>Variable Refrigerant Flow systems connect many indoor units to one or a few outdoor units through refrigerant piping. The outdoor unit varies its output to match demand.</p>
<ul>
<li><strong>Good for:</strong> large villas, boutique hotels, offices and apartments with many rooms.</li>
<li><strong>Pros:</strong> good part-load efficiency, fewer outdoor units, central controls, some systems can recover heat between zones.</li>
<li><strong>Cons:</strong> higher initial cost, long refrigerant pipe runs need careful design and installation, leak detection matters in small rooms.</li>
</ul>
<h3>Chilled water systems</h3>
<p>A central chiller plant produces chilled water, which is pumped to fan coil units and air handling units around the building.</p>
<ul>
<li><strong>Good for:</strong> large hotels, resorts with central plant, hospitals and large commercial buildings.</li>
<li><strong>Pros:</strong> efficient at scale, long life, water instead of refrigerant in occupied areas, excellent for treating fresh air centrally.</li>
<li><strong>Cons:</strong> highest initial cost, needs a plant room, pumps and maintenance staff.</li>
</ul>
<h2>Quick comparison</h2>
<table>
<thead>
<tr>
<th>Factor</th>
<th>Split</th>
<th>VRF</th>
<th>Chilled water</th>
</tr>
</thead>
<tbody><tr>
<td>Typical scale</td>
<td>Small</td>
<td>Small to large</td>
<td>Large</td>
</tr>
<tr>
<td>Initial cost</td>
<td>Lowest</td>
<td>Medium</td>
<td>Highest</td>
</tr>
<tr>
<td>Efficiency at part load</td>
<td>Varies by model</td>
<td>Good</td>
<td>Good at scale</td>
</tr>
<tr>
<td>Fresh air treatment</td>
<td>Limited</td>
<td>Needs separate units</td>
<td>Excellent through AHUs</td>
</tr>
<tr>
<td>Plant space</td>
<td>Outdoor units only</td>
<td>Few outdoor units</td>
<td>Plant room, cooling equipment, pumps</td>
</tr>
<tr>
<td>Maintenance</td>
<td>Simple, many units</td>
<td>Specialist</td>
<td>Specialist, central</td>
</tr>
</tbody></table>
<h2>Goa-specific points</h2>
<p><strong>Humidity matters as much as temperature.</strong> In Goa&#39;s humid months, a system that only lowers temperature leaves rooms cold and clammy. Size for the <strong>latent load</strong>, consider dedicated dehumidification for villas that are closed for long periods, and treat fresh air before it enters rooms.</p>
<p><strong>Fresh air in hotels.</strong> Guest rooms need fresh air and bathroom exhaust. A dedicated fresh air unit that pre-cools and dries outside air often improves comfort more than bigger room units would.</p>
<p><strong>Outdoor units near the sea.</strong> Specify anti-corrosion coatings on coastal sites and plan locations with maintenance access and good airflow, away from where hot discharge air is drawn back in.</p>
<p><strong>Occupancy patterns.</strong> Holiday villas and seasonal resorts run at low occupancy for parts of the year. Systems with good part-load efficiency and zone control cut running costs in those months.</p>
<p><strong>Noise and appearance.</strong> Outdoor units on villa façades and hotel rooftops need screening and acoustic care, especially near bedrooms and pools.</p>
<p>More on building for local conditions in <a href="/blog/designing-for-goa-coastal-climate/">designing for Goa&#39;s coastal climate</a>.</p>
<h2>Running costs over the years</h2>
<p>The cheapest system to buy is rarely the cheapest to own. When comparing options, ask for the expected annual electricity use at your actual occupancy, the maintenance contract cost, and the expected life of the main equipment. For a resort that runs all year, a more efficient system can repay its higher price within a few years; for a villa used a few months a year, simplicity and low standby losses may matter more.</p>
<h2>Start with a heat load calculation</h2>
<p>Whatever system you&#39;re leaning towards, the right answer starts with a room-by-room <strong>heat load calculation</strong> based on orientation, glazing, occupancy, equipment and fresh air. It prevents both undersizing (uncomfortable rooms) and oversizing (wasted capital and electricity).</p>
<p>IMI Design&#39;s engineers design <a href="/services/mep-design/">HVAC and electrical systems</a> alongside our plumbing and fire protection work, to NBC 2016 and ASHRAE guidance. <a href="/contact/">Send us your plans</a> for advice on the right system.</p>
$imi$, services = array['services/mep-design/']::text[], updated_at = now()
  where slug = 'hvac-options-villas-hotels-goa' and md5(body_md) = '75a1aa578ad01ba26389d19c27089d66';
update blog_posts set status = 'draft', updated_at = now() where slug = 'bim-outsourcing-to-india-guide';
update blog_posts set body_md = $imi$A **combined services drawing (CSD)**, also called a coordinated services drawing, shows every building service in an area on one drawing: ducts, pipes, cable trays, sprinkler mains and drainage, with their sizes, levels and clearances. It is the drawing that proves all the services actually fit in the ceiling void and shafts before anything is installed.

## Why CSDs matter

Each MEP discipline is usually designed separately: the HVAC engineer lays out ducts, the electrical engineer cable trays, the fire engineer sprinkler mains. Each drawing works on its own. Put them together in a 600 mm ceiling void under a 700 mm beam and they often don't.

Without a CSD, these clashes are found on site, where they cost the most: installed work is taken down, ducts are re-made, beams get cored without structural approval, and the ceiling height drops. A CSD moves that problem to the drawing board.

## What a CSD shows

A good combined services drawing includes:

- **Every service** in the area, drawn in a distinct line type or colour
- **Sizes** of ducts, pipes and trays
- **Levels**: bottom-of-duct, centre-line or bottom-of-tray levels from finished floor
- **Sections** through the most congested zones, showing the stacking order
- **Structure**: beams, columns and slab edges with their depths
- **Clearances** for insulation, access, maintenance and the ceiling system
- **Sleeves and openings** through walls and beams, cross-referenced to [builder's work drawings](/glossary/#builder-s-work-drawings-bwd)

## The stacking order

Most CSDs follow an agreed priority so decisions are consistent:

1. **Gravity drainage** first, because it needs a continuous fall and can't go up and over obstacles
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

Usually the MEP contractor produces the CSD from the consultant's design, and the consultant reviews it for design intent. The main contractor checks it against the structure and architectural ceilings, and on many projects it must be approved before installation starts. Make the approval route clear in the contract.

## Common mistakes

- **Leaving out insulation and supports.** A duct that fits without insulation and hangers often doesn't fit with them.
- **No sections.** Plans alone can't show stacking in congested corridors.
- **Ignoring access.** Valves, dampers and fan coil units need space to be maintained.
- **Coordinating too late.** CSDs started after installation begins only document problems.

## Where IMI Design fits

Our plumbing and fire protection packages include sections at congested points, such as sprinkler mains below basement beams, so whoever prepares the combined services drawings starts from coordinated levels. See our [fire protection](/services/fire-protection-design/) and [plumbing](/services/plumbing-design/) design, or [send us your drawings](/contact/).$imi$, body_html = $imi$<p>A <strong>combined services drawing (CSD)</strong>, also called a coordinated services drawing, shows every building service in an area on one drawing: ducts, pipes, cable trays, sprinkler mains and drainage, with their sizes, levels and clearances. It is the drawing that proves all the services actually fit in the ceiling void and shafts before anything is installed.</p>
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
<h2>Where IMI Design fits</h2>
<p>Our plumbing and fire protection packages include sections at congested points, such as sprinkler mains below basement beams, so whoever prepares the combined services drawings starts from coordinated levels. See our <a href="/services/fire-protection-design/">fire protection</a> and <a href="/services/plumbing-design/">plumbing</a> design, or <a href="/contact/">send us your drawings</a>.</p>
$imi$, services = array['services/fire-protection-design/','services/mep-design/']::text[], updated_at = now()
  where slug = 'combined-services-drawings-csd-explained' and md5(body_md) = '90d365144fe7cdd9a5750aace8e7d04a';
update blog_posts set body_md = $imi$**CAD to BIM conversion** turns existing 2D drawings, in DWG or PDF, into an intelligent 3D model, usually in Revit. It is used to coordinate new services in an existing building, to plan a refurbishment, to give a facility team a working model, or to bring a project that started in 2D into a BIM workflow.

## When CAD to BIM makes sense

- **Refurbishments and fit-outs**, where new MEP has to fit around existing structure
- **Projects switching to BIM** mid-design, often because an authority or client requires it
- **Facility management**, where an owner wants a model of the building and its plant
- **Portfolio records** for owners with many buildings drawn in 2D

If the drawings don't reflect what was built, consider **scan to BIM** instead or as well: a laser survey captures the building as it is, and the model is built from the point cloud.

## What you need to provide

The quality of the model depends on the inputs:

- **Floor plans, sections and elevations** for every level, ideally in DWG
- **Structural drawings**: grids, column and beam sizes, slab levels
- **MEP drawings** if services are to be modelled
- **Your standards**: Revit version, template, naming and LOD
- **Known differences**: notes of anything built differently from the drawings

PDF drawings work, but DWG is faster and more accurate because dimensions can be read directly.

## How the conversion runs

1. **Drawing review.** Drawings are checked against each other. Plans that don't match sections, missing levels and conflicting dimensions are listed as questions before modelling starts.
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
- **Skipping shared coordinates.** Without them the model won't line up with other disciplines or a survey.

## Before you start

Ask for one typical floor as a pilot, check it against the drawings yourself, and only then agree the rest of the building. It is the quickest way to find out whether the LOD, naming and templates are right. Look up related terms in our [glossary](/glossary/).$imi$, body_html = $imi$<p><strong>CAD to BIM conversion</strong> turns existing 2D drawings, in DWG or PDF, into an intelligent 3D model, usually in Revit. It is used to coordinate new services in an existing building, to plan a refurbishment, to give a facility team a working model, or to bring a project that started in 2D into a BIM workflow.</p>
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
<h2>Before you start</h2>
<p>Ask for one typical floor as a pilot, check it against the drawings yourself, and only then agree the rest of the building. It is the quickest way to find out whether the LOD, naming and templates are right. Look up related terms in our <a href="/glossary/">glossary</a>.</p>
$imi$, services = array['services/mep-design/']::text[], updated_at = now()
  where slug = 'cad-to-bim-conversion-guide' and md5(body_md) = 'ea235bd64dec1bb7da17fc81e68f9af7';
update blog_posts set body_md = $imi$**MEP shop drawings** are the detailed drawings a contractor prepares to show exactly how mechanical, electrical, plumbing and fire protection systems will be fabricated and installed. They turn the consultant's design into something the site team can build, and on most projects they must be approved before work starts.

## Design drawings vs shop drawings

| Design drawings | Shop drawings |
|---|---|
| Prepared by the consultant | Prepared by the contractor (or their drafting team) |
| Show design intent: routes, sizes, equipment | Show exact installation: fittings, levels, supports |
| Often schematic in congested areas | Coordinated with structure and other trades |
| Generic equipment | Approved manufacturers' equipment with real dimensions |

## What MEP shop drawings should include

### HVAC
- Duct routes with sizes, **bottom-of-duct levels**, fittings, dampers and access doors
- Diffuser and grille positions coordinated with the ceiling layout
- Chilled water or refrigerant pipe routes, sizes and valves
- Equipment with the approved manufacturer's dimensions, connections and service space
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
4. **Reference the design.** Note any deviation from the consultant's drawings and why.
5. **Follow the project's sheet standards**: title block, numbering, revision clouds and transmittals.
6. **Respond to comments clearly**, with a comment log showing how each was closed.

## Shop drawings from BIM

Producing shop drawings from a Revit model at [LOD 400](/blog/lod-in-bim-explained/) means plans, sections and schedules always agree, quantities come straight from the model, and changes update everywhere at once. Duct and pipe spool drawings can be taken from the same model for prefabrication.

## Where IMI Design fits

We prepare design drawings, not shop drawings: [plumbing](/services/plumbing-design/) and [fire protection](/services/fire-protection-design/) packages with layouts, schematics, isometrics and details that contractors' shop drawings are based on, and we answer contractors' questions during construction. [Send us your project](/contact/).$imi$, body_html = $imi$<p><strong>MEP shop drawings</strong> are the detailed drawings a contractor prepares to show exactly how mechanical, electrical, plumbing and fire protection systems will be fabricated and installed. They turn the consultant&#39;s design into something the site team can build, and on most projects they must be approved before work starts.</p>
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
<h2>Where IMI Design fits</h2>
<p>We prepare design drawings, not shop drawings: <a href="/services/plumbing-design/">plumbing</a> and <a href="/services/fire-protection-design/">fire protection</a> packages with layouts, schematics, isometrics and details that contractors&#39; shop drawings are based on, and we answer contractors&#39; questions during construction. <a href="/contact/">Send us your project</a>.</p>
$imi$, services = array['services/mep-design/','services/plumbing-design/']::text[], updated_at = now()
  where slug = 'mep-shop-drawings-guide' and md5(body_md) = 'a0368e083525bcad27db606aa85372ed';

-- project pages: link each project to its service
update site_projects set services = array['services/fire-protection-design/']::text[] where slug = 'fire-protection-dabolim';
update site_projects set services = array['services/plumbing-design/']::text[] where slug = 'plumbing-design-vasco-da-gama';
update site_projects set services = array['services/plumbing-design/']::text[] where slug = 'villa-plumbing-arossim';
update site_projects set services = array['services/infrastructure-design/']::text[] where slug = 'plotted-development-infrastructure-issorcim';

-- articles that still link to the removed pages (should be none; fix any listed here in Website → Blog)
select slug, title from blog_posts where status = 'published' and body_md ~ 'services/(bim-services|bim-outsourcing|structural-design|peb-design)';

-- IMI Design app · calculation sheets and Fire NOC tracking
-- Run once in Supabase → SQL Editor, before uploading the new app. Safe to run again.

-- design calculation sheets (Calculations in the app)
create table if not exists calc_sheets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  number text,
  kind text not null,
  title text not null,
  inputs jsonb not null default '{}'::jsonb,
  notes text,
  checked_by text,
  prepared_by uuid,
  sheet_date date default current_date,
  drawing_id uuid references drawings(id) on delete set null,   -- the CA document in the drawing register
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table calc_sheets enable row level security;
alter table calc_sheets drop constraint if exists calc_sheets_kind_check;
alter table calc_sheets add constraint calc_sheets_kind_check check (kind in ('water','pipe','riser','pump','drain','fire','alarm','firereq','points','elecload','cable','lighting','earthing','hvacload','vent','duct'));
drop policy if exists "team" on calc_sheets;
create policy "team" on calc_sheets for all using (is_member()) with check (is_member());
do $$ begin
  begin execute 'alter publication supabase_realtime add table calc_sheets'; exception when duplicate_object then null; end;
end $$;

-- approvals: an inspection stage, and a document checklist (used for fire NOCs)
alter table approvals drop constraint if exists approvals_status_check;
alter table approvals add constraint approvals_status_check check (status in ('preparing','submitted','inspection','query','approved','rejected'));
alter table approvals add column if not exists checklist jsonb not null default '[]'::jsonb;
alter table approvals add column if not exists inspection_on date;
