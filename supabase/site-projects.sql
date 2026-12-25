-- IMI Design · website projects (Website → Projects in the app)
-- Run once in Supabase → SQL Editor. Safe to run again: it won't duplicate or overwrite projects you've edited.

create table if not exists site_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sort_order int not null default 100,
  title text not null,                 -- card title on the Projects page
  short text,                          -- short name for menus, e.g. "Villa plumbing, Arossim"
  heading text,                        -- big heading on the project page (defaults to the title)
  seo_title text,
  excerpt text not null default '',    -- meta description for Google
  keywords text,
  location text,
  summary text not null default '',    -- one or two lines under the card title
  lede text not null default '',       -- introduction under the page heading
  services text[] not null default '{}',
  facts jsonb not null default '[]',   -- [["Location","Vasco da Gama"],["Service","…"]]
  faqs jsonb not null default '[]',    -- [["Question","Answer"]]
  cover_url text, cover_alt text, cover_w int, cover_h int,
  body_md text not null default '',
  body_html text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  updated_at timestamptz not null default now(),
  created_at timestamptz default now()
);
alter table site_projects enable row level security;
drop policy if exists "read" on site_projects; drop policy if exists "write" on site_projects;
create policy "read" on site_projects for select using (is_member());
create policy "write" on site_projects for all using (is_manager()) with check (is_manager());
do $$ begin
  begin execute 'alter publication supabase_realtime add table site_projects'; exception when duplicate_object then null; end;
end $$;

insert into site_projects (slug, sort_order, title, short, heading, seo_title, excerpt, keywords, location, summary, lede, services, facts, faqs, cover_url, cover_alt, cover_w, cover_h, body_md, body_html, status) values
('fire-protection-dabolim', 1, 'Fire protection design for a residential and commercial building, Dabolim', 'Fire protection, Dabolim', 'Fire protection design for a residential and commercial building in Dabolim', 'Fire Protection Design, Dabolim, Goa | IMI Design Project', 'Fire protection design to NBC 2016 and IS 15105 for a basement plus six-floor building in Dabolim, Goa: downcomer, sprinklers and terrace fire pump.', 'fire protection design Goa, fire fighting design Dabolim, downcomer system NBC, sprinkler design basement parking, fire NOC drawings Goa, IS 15105', 'Dabolim, Mormugao, Goa', 'Downcomer, hose reels, basement and shop sprinklers, terrace tank and fire pump for a building with basement parking, ground-floor shops and six upper floors.', 'Basement parking, shops on the ground floor and apartments on six floors above. We designed the complete fire protection system to the National Building Code for its height and occupancy.', array['services/fire-protection-design/']::text[], '[["Location","Dabolim, Mormugao, Goa"],["Service","Fire protection design"],["Building","Basement, ground and six floors"],["Codes","NBC 2016 Part 4, IS 15105:2021, IS 3844, IS 13039"],["Package","6 A0 sheets, March 2026"]]'::jsonb, '[["Which fire protection system does a 15 to 35 m building need under NBC 2016?","It depends on the occupancy and height. For this building, the NBC 2016 minimum requirements called for a downcomer with landing valves, first-aid hose reels on every floor, fire extinguishers, a terrace fire water tank, and sprinklers in the basement and designated areas. We check the table for each building''s occupancy and height."],["Why was a terrace fire pump needed?","The terrace tank could not give the minimum residual pressure required at the upper outlets by gravity alone, so a terrace pump keeps the downcomer pressurised."]]'::jsonb, '/projects/dabolim-fire-schematic.png', 'Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet', 1000, 1702, '## The brief

The building sits in the 15 to 35 metre height category of NBC 2016, with apartments above a commercial ground floor and a basement car park. The owner needed a complete fire protection design that the contractor could build from and that would support the fire NOC application.

## What we designed

- A downcomer system with landing valves and first-aid hose reels on every floor
- Wet-pipe automatic sprinklers: ordinary hazard in the basement car park and light hazard in the ground-floor shops
- A terrace fire water tank with a terrace fire pump and bypass, because gravity head alone could not give the required pressure at the upper outlets
- A fire brigade inlet at road level and floor control stations with flow switches
- Fire extinguishers on every floor
- Hydraulic isometrics, testing and commissioning notes, and standard installation details

![Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet](/projects/dabolim-fire-schematic.png "Fire protection schematic: terrace tank and fire pump feeding the downcomer, with landing valves and hose reels on each floor (sheet FP-103).")

## Sprinklers coordinated with the structure

Basement piping is exposed, so the mains run below the structural beams with upright sprinklers at code clearance from the slab, and headroom over the parking bays was checked in section. Sprinkler spacing, coverage per head and distance from walls follow IS 15105 for each hazard class.

![Isometric of the basement sprinkler network with pipe sizes and run lengths, Dabolim, Goa](/projects/dabolim-sprinkler-isometric.png "Basement sprinkler isometric with pipe sizes and run lengths for the hydraulic calculation (sheet FP-102).")

![Section through the basement car park showing sprinkler mains below the beams](/projects/dabolim-basement-section.png "Section through the basement: sprinkler mains below the beams, clear of the parked cars.")
', '<h2>The brief</h2>
<p>The building sits in the 15 to 35 metre height category of NBC 2016, with apartments above a commercial ground floor and a basement car park. The owner needed a complete fire protection design that the contractor could build from and that would support the fire NOC application.</p>
<h2>What we designed</h2>
<ul>
<li>A downcomer system with landing valves and first-aid hose reels on every floor</li>
<li>Wet-pipe automatic sprinklers: ordinary hazard in the basement car park and light hazard in the ground-floor shops</li>
<li>A terrace fire water tank with a terrace fire pump and bypass, because gravity head alone could not give the required pressure at the upper outlets</li>
<li>A fire brigade inlet at road level and floor control stations with flow switches</li>
<li>Fire extinguishers on every floor</li>
<li>Hydraulic isometrics, testing and commissioning notes, and standard installation details</li>
</ul>
<p><img src="/projects/dabolim-fire-schematic.png" alt="Fire protection schematic of a basement plus six-floor building in Dabolim, Goa, with terrace tank, fire pump, downcomer, hose reels and fire brigade inlet" title="Fire protection schematic: terrace tank and fire pump feeding the downcomer, with landing valves and hose reels on each floor (sheet FP-103)."></p>
<h2>Sprinklers coordinated with the structure</h2>
<p>Basement piping is exposed, so the mains run below the structural beams with upright sprinklers at code clearance from the slab, and headroom over the parking bays was checked in section. Sprinkler spacing, coverage per head and distance from walls follow IS 15105 for each hazard class.</p>
<p><img src="/projects/dabolim-sprinkler-isometric.png" alt="Isometric of the basement sprinkler network with pipe sizes and run lengths, Dabolim, Goa" title="Basement sprinkler isometric with pipe sizes and run lengths for the hydraulic calculation (sheet FP-102)."></p>
<p><img src="/projects/dabolim-basement-section.png" alt="Section through the basement car park showing sprinkler mains below the beams" title="Section through the basement: sprinkler mains below the beams, clear of the parked cars."></p>
', 'published'),
('plumbing-design-vasco-da-gama', 2, 'Plumbing design for a mixed-use building with stack parking, Vasco da Gama', 'Plumbing, Vasco da Gama', 'Plumbing design for a mixed-use building with stack parking in Vasco da Gama', 'Plumbing Design, Mixed-Use Building, Vasco | IMI Design', 'Water supply and drainage design to NBC 2016 Part 9 for a stilt plus eight-floor mixed-use building with stack parking in Vasco da Gama, Goa.', 'plumbing design Vasco da Gama, plumbing consultant Goa, water supply design NBC 2016, drainage design building Goa, MEP consultant Vasco', 'Vasco da Gama, Goa', 'Water supply and drainage for a stilt plus eight-floor building: 75,000 L sump, 30,000 L overhead tank, separate grey, black and rainwater stacks.', 'Shops and apartments over a stilt level with twin mechanical stack parking, eight floors above. We designed the complete water supply and drainage systems.', array['services/mep-design/']::text[], '[["Location","Vasco da Gama, Goa"],["Service","Plumbing: water supply and drainage"],["Building","Stilt with stack parking, eight upper floors"],["Codes","NBC 2016 Part 9, IS 2065, IS 1172"],["Package","17 A0 sheets, April 2026"]]'::jsonb, '[]'::jsonb, '/projects/vasco-drainage-isometric.png', 'Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama', 1000, 1298, '## Water supply

Water is stored in a 75,000 litre underground sump, which includes a 25,000 litre reserve for fire fighting, and pumped by transfer pumps to a 30,000 litre overhead tank that feeds the building by gravity. Every floor has its own isolation valves for maintenance, and showers get hot water from electric heaters.

## Drainage

Grey water and black water run in separate stacks, sized from drainage fixture units to NBC 2016, with vents to prevent trap siphonage. Rainwater from the roof and terraces is collected separately to the storm drains. Below the stilt level, drainage is carried under the stack parking to inspection chambers and the underground network.

![Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama](/projects/vasco-drainage-isometric.png "Drainage isometric from the first-floor toilets and kitchen down to the inspection chamber (sheet DR-109).")

## Details the contractor can build from

Each toilet and kitchen is drawn at 1:20 in plan and isometric, with every pipe size, slope, floor trap and cleanout located, so nothing is left to be decided on site.

![Enlarged toilet and kitchen drainage plan at 1:20 with pipe sizes and cleanouts](/projects/vasco-toilet-drainage-plan.png "Enlarged drainage plan of a toilet and kitchen at 1:20 (sheet DR-109).")
', '<h2>Water supply</h2>
<p>Water is stored in a 75,000 litre underground sump, which includes a 25,000 litre reserve for fire fighting, and pumped by transfer pumps to a 30,000 litre overhead tank that feeds the building by gravity. Every floor has its own isolation valves for maintenance, and showers get hot water from electric heaters.</p>
<h2>Drainage</h2>
<p>Grey water and black water run in separate stacks, sized from drainage fixture units to NBC 2016, with vents to prevent trap siphonage. Rainwater from the roof and terraces is collected separately to the storm drains. Below the stilt level, drainage is carried under the stack parking to inspection chambers and the underground network.</p>
<p><img src="/projects/vasco-drainage-isometric.png" alt="Drainage isometric from first-floor toilets and kitchen to the inspection chamber, mixed-use building in Vasco da Gama" title="Drainage isometric from the first-floor toilets and kitchen down to the inspection chamber (sheet DR-109)."></p>
<h2>Details the contractor can build from</h2>
<p>Each toilet and kitchen is drawn at 1:20 in plan and isometric, with every pipe size, slope, floor trap and cleanout located, so nothing is left to be decided on site.</p>
<p><img src="/projects/vasco-toilet-drainage-plan.png" alt="Enlarged toilet and kitchen drainage plan at 1:20 with pipe sizes and cleanouts" title="Enlarged drainage plan of a toilet and kitchen at 1:20 (sheet DR-109)."></p>
', 'published'),
('villa-plumbing-arossim', 3, 'Plumbing design for a single-family villa, Arossim', 'Villa plumbing, Arossim', 'Plumbing design for a single-family villa in Arossim', 'Villa Plumbing Design, Arossim, Goa | IMI Design Project', 'Hot and cold water, solar water heating, booster pumps and drainage design for the reconstruction and extension of a family villa in Arossim, Goa.', 'villa plumbing design Goa, villa MEP consultant Goa, solar water heater design villa, plumbing consultant Mormugao, water supply design villa', 'Arossim, Mormugao, Goa', 'Hot and cold water, solar water heating, booster pumps and drainage for the reconstruction and extension of a family villa.', 'The reconstruction and extension of a family home on two floors. We sized the water supply from a demand calculation and designed every bathroom, the kitchen and the drainage.', array['services/mep-design/']::text[], '[["Location","Arossim, Mormugao, Goa"],["Service","Plumbing: water supply and drainage"],["Building","Villa reconstruction and extension, G+1"],["Codes","NBC 2016 Part 9, IS 2065, IS 1172"],["Package","22 A3 sheets, March 2026"]]'::jsonb, '[]'::jsonb, '/projects/arossim-water-schematic.png', 'Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater', 1400, 455, '## Sized from a demand calculation

| Item | Design value |
|---|---|
| Occupants | 14 people |
| Hot water demand | 560 litres a day, at 40 litres per person |
| Underground tank | 4,000 litres |
| Overhead tank | 2,000 litres |
| Transfer pump | 6 m³/h at 20 m head |
| Booster set | 1 duty and 1 standby, 6 m³/h at 20 m head, with pressure control (optional) |
| Solar water heater | 500 litres a day with 3 kW electric backup |

Hot and cold water run in CPVC to every fixture, with isolation valves for each bathroom. Pipe sizes come from water supply fixture units to NBC 2016.

![Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater](/projects/arossim-water-schematic.png "Water supply schematic with fixture units and pipe sizes for every fixture (sheet WS-109).")

## Every bathroom drawn in 3D

Isometrics of each toilet, the utility and the kitchen show the plumber every pipe size, valve and connection height.

![Isometric views of the ground-floor toilets, utility and kitchen water supply in the Arossim villa](/projects/arossim-toilet-isometrics.png "Ground-floor toilet, utility and kitchen isometrics (sheet WS-110).")

## Drainage

Soil, waste and vent stacks with traps and cleanouts, roof rainwater pipes, and a trapped gully chamber before disposal to the soak pit.
', '<h2>Sized from a demand calculation</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Design value</th>
</tr>
</thead>
<tbody><tr>
<td>Occupants</td>
<td>14 people</td>
</tr>
<tr>
<td>Hot water demand</td>
<td>560 litres a day, at 40 litres per person</td>
</tr>
<tr>
<td>Underground tank</td>
<td>4,000 litres</td>
</tr>
<tr>
<td>Overhead tank</td>
<td>2,000 litres</td>
</tr>
<tr>
<td>Transfer pump</td>
<td>6 m³/h at 20 m head</td>
</tr>
<tr>
<td>Booster set</td>
<td>1 duty and 1 standby, 6 m³/h at 20 m head, with pressure control (optional)</td>
</tr>
<tr>
<td>Solar water heater</td>
<td>500 litres a day with 3 kW electric backup</td>
</tr>
</tbody></table>
<p>Hot and cold water run in CPVC to every fixture, with isolation valves for each bathroom. Pipe sizes come from water supply fixture units to NBC 2016.</p>
<p><img src="/projects/arossim-water-schematic.png" alt="Water supply schematic of a two-storey villa in Arossim, Goa, with hot and cold water to every fixture, overhead tank, booster pumps and solar water heater" title="Water supply schematic with fixture units and pipe sizes for every fixture (sheet WS-109)."></p>
<h2>Every bathroom drawn in 3D</h2>
<p>Isometrics of each toilet, the utility and the kitchen show the plumber every pipe size, valve and connection height.</p>
<p><img src="/projects/arossim-toilet-isometrics.png" alt="Isometric views of the ground-floor toilets, utility and kitchen water supply in the Arossim villa" title="Ground-floor toilet, utility and kitchen isometrics (sheet WS-110)."></p>
<h2>Drainage</h2>
<p>Soil, waste and vent stacks with traps and cleanouts, roof rainwater pipes, and a trapped gully chamber before disposal to the soak pit.</p>
', 'published'),
('plotted-development-infrastructure-issorcim', 4, 'Roads and utilities for a 21-plot development, Issorcim', 'Plotted development, Issorcim', 'Roads and utilities for a 21-plot development in Issorcim', 'Roads & Utilities, Plotted Development, Goa | IMI Design', 'Road, drainage, sewer, water supply, hydrant and street lighting design in Civil 3D for a 21-plot development in Issorcim, Mormugao, Goa.', 'plotted development design Goa, road and drainage design Goa, layout infrastructure design, Civil 3D road design, sewer and water supply layout Goa, plot layout utilities', 'Issorcim, Mormugao, Goa', 'Road alignment, U-drains, sewer, water supply, hydrants, street lighting and a utility corridor, designed in Civil 3D.', 'Everything a new layout needs before the first plot is sold: internal road, storm water, sewer, potable water, fire hydrants, street lighting and ducts for power, telecom and gas.', array[]::text[], '[["Location","Issorcim, Mormugao, Goa"],["Service","Infrastructure design in Civil 3D"],["Layout","21 plots, two road alignments"],["Codes","IRC 86, IRC:SP:42, IRC 98, MoRTH, CPHEEO, IS 4111"],["Package","17 A0 sheets, July 2026"]]'::jsonb, '[]'::jsonb, '/projects/issorcim-master-plan.png', 'Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights', 1400, 1054, '## One corridor, every service

We designed the road and the services within it together, so the U-drains, sewer, water main, hydrants, street lights and utility ducts each have their own place in the cross section with the clearances the codes require.

![Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights](/projects/issorcim-master-plan.png "Master plan with chainages, U-drains, manholes, hydrants, street lights and the water tanks (sheet 04).")

## What we designed

- Horizontal and vertical road alignment, with cross sections every 10 metres
- U-drains and catch pits set to invert levels for positive drainage
- Sewer lines, manholes and inspection chambers
- Borewell, underground sump, pump house and an elevated overhead tank
- Water mains and fire hydrants
- Street lighting and electrical distribution pillars
- A utility corridor for electricity, telecom and gas
- Quantities of material

![Longitudinal road profile with design and ground levels, vertical curves and U-drain invert levels](/projects/issorcim-road-profile.png "Longitudinal profile with design and existing levels, vertical curves and U-drain inverts.")

![Road cross sections at 10 m intervals showing pavement and U-drains](/projects/issorcim-cross-sections.png "Cross sections at 10 m intervals.")

![Plan and elevation of the overhead water tank on RCC staging](/projects/issorcim-overhead-tank.png "Overhead water tank on RCC staging, plan and elevation (sheet 35).")
', '<h2>One corridor, every service</h2>
<p>We designed the road and the services within it together, so the U-drains, sewer, water main, hydrants, street lights and utility ducts each have their own place in the cross section with the clearances the codes require.</p>
<p><img src="/projects/issorcim-master-plan.png" alt="Master plan of a 21-plot development in Issorcim, Goa, showing the road alignment with chainages, U-drains, manholes, hydrants and street lights" title="Master plan with chainages, U-drains, manholes, hydrants, street lights and the water tanks (sheet 04)."></p>
<h2>What we designed</h2>
<ul>
<li>Horizontal and vertical road alignment, with cross sections every 10 metres</li>
<li>U-drains and catch pits set to invert levels for positive drainage</li>
<li>Sewer lines, manholes and inspection chambers</li>
<li>Borewell, underground sump, pump house and an elevated overhead tank</li>
<li>Water mains and fire hydrants</li>
<li>Street lighting and electrical distribution pillars</li>
<li>A utility corridor for electricity, telecom and gas</li>
<li>Quantities of material</li>
</ul>
<p><img src="/projects/issorcim-road-profile.png" alt="Longitudinal road profile with design and ground levels, vertical curves and U-drain invert levels" title="Longitudinal profile with design and existing levels, vertical curves and U-drain inverts."></p>
<p><img src="/projects/issorcim-cross-sections.png" alt="Road cross sections at 10 m intervals showing pavement and U-drains" title="Cross sections at 10 m intervals."></p>
<p><img src="/projects/issorcim-overhead-tank.png" alt="Plan and elevation of the overhead water tank on RCC staging" title="Overhead water tank on RCC staging, plan and elevation (sheet 35)."></p>
', 'published')
on conflict (slug) do nothing;
