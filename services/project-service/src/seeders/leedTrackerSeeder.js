const Logger = require("@leed-ai/logger");
const { serviceCommunicator } = require("@leed-ai/event-bus");
const LeedTracker = require("../models/LeedTracker");

const logger = new Logger("leed-tracker-seeder");

const REQUIREMENTS = {
  IPPR1: "Integrative Project Planning and Design",
  IPCR1:
    "Throughout the design phases, identify opportunities to achieve synergies across disciplines and building systems. Use the analyses to inform the owner's project requirements (OPR), basis of design (BOD), design documents, and construction documents. Energy-Related Systems - Perform a preliminary 'simple box' energy modeling analysis before the completion of schematic design that explores how to reduce energy loads in the building. Water-Related Systems - Perform a preliminary water budget analysis before the completion of schematic design that explores how to reduce potable water loads in the building.",

  LTCR1:
    "Locate the project within the boundary of a development certified under LEED for Neighborhood Development (Stage 2 or Stage 3 under the Pilot or 2009 rating systems, Certified Plan or Certified Project under the LEED v4 rating system). Projects attempting this credit are not eligible to earn points under other Location and Transportation credits.",
  LTCR2:
    "OPTION 1: Locate the development footprint on land that has been previously developed. OPTION 2: Locate the development footprint on land that has been previously developed or do not develop buildings, roads, or parking areas on portions of sites that meet any one of the following criteria: Prime farmland, Floodplains, Water bodies, Wetlands, Habitat for threatened or endangered species.",
  LTCR3:
    "OPTION 1: Historic district - Locate the project on an infill location in a historic district. OPTION 2: Priority designation - Locate the project on a site listed by the EPA National Priorities List, Federal Empowerment Zone site, Federal Enterprise Community site, Federal Renewal Community site, Department of the Treasury Community Development Financial Institutions Fund Qualified Low-Income Community, site in a U.S. Department of Housing and Urban Development's Qualified Census Tract (QCT) or Difficult Development Area (DDA), or local equivalent program. OPTION 3: Brownfield remediation - Locate on a brownfield where soil or groundwater contamination has been identified and perform remediation.",
  LTCR4:
    "OPTION 1: Surrounding density (2–3 points) - Locate on a site whose surrounding existing density within a ¼-mile [400-meter] radius of the project boundary meets the values in Table 1. OPTION 2: Diverse uses (1–2 points) - Construct or renovate a building such that the building's main entrance is within a ½-mile (800-meter) walking distance of the main entrance of four to seven (1 point) or eight or more (2 points) existing and publicly available diverse uses. OPTION 3: Walkable Location (1-5 points) - Locate on a site with a Walk Score® or equivalent third-party walkability assessment.",
  LTCR5:
    "Locate any functional entry of the project within a ¼-mile (400-meter) walking distance of existing or planned bus, streetcar, or rideshare stops, or within a ½-mile (800-meter) walking distance of existing or planned bus rapid transit stops, light or heavy rail stations, commuter rail stations or ferry terminals. The transit service at those stops and stations in aggregate must meet the minimums listed in Tables 1 and 2.",
  LTCR6:
    "Bicycle network - Design or locate the project such that a functional entry and/or bicycle storage is within a 200-yard (180-meter) walking distance or bicycling distance from a bicycle network that connects to at least 10 diverse uses or a bus rapid transit stop, light or heavy rail station, commuter rail station, or ferry terminal. Bicycle Storage and Shower Rooms - Provide long-term bicycle storage for at least 5% of all regular building occupants and provide at least one on-site shower with changing facility for the first 100 regular building occupants.",
  LTCR7:
    "Do not exceed the minimum local code requirements for parking capacity. Provide parking capacity that is a percentage reduction below the base ratios recommended by the Parking Consultants Council. CASE 1: Baseline location - Projects must achieve a 20% reduction from the base ratios. CASE 2: Dense and/or transit-served location - Projects earning 1 or more points under either LT Credit Surrounding Density and Diverse Uses or LT Credit Access to Quality Transit must achieve a 40% reduction from the base ratios. Provide preferred parking for carpools for 5% of the total parking spaces after reductions are made from the base ratios.",
  LTCR8:
    "OPTION 1: Electric Vehicle Supply Equipment (1 point) - Install electrical vehicle supply equipment (EVSE) in 5% of all parking spaces used by the project or at least two spaces, whichever is greater. OPTION 2: Electric Vehicle Ready Infrastructure (1 point) - Make 10% of all parking spaces or at least 6 spaces EV Ready, whichever is greater.",
  SSPR1:
    "Design a sediment and erosion control plan, which is specific to the site and conforms to the 2012 EPA Construction General Permit (CGP) or local equivalent, whichever is more stringent. The plan shall meet the following objectives: Prevent loss of soil during construction by stormwater runoff and/or wind erosion, including protecting topsoil by stockpiling for reuse; Prevent sedimentation of storm sewer or receiving streams; Prevent polluting with dust and particulate matter.",
  SSCR1:
    "Complete and document a site survey or assessment that includes the following information: Topography, Hydrology, Climate, Vegetation, Soils, Human use, Human health effects. The survey or assessment should demonstrate the relationships between the site features and topics listed above and how these features influenced the project design.",
  SSCR2:
    "Preserve and protect from all development and construction activity 40% of the greenfield area on the site (if such areas exist). AND Restore a portion of the site (including the building footprint) identified as previously disturbed and follow vegetation and soil requirements. 15% of total site area restored - 1 point, 30% of total site area restored - 2 points.",
  SSCR3:
    "Provide outdoor space greater than or equal to 30% of the total site area (including building footprint). A minimum of 25% of that outdoor space must be vegetated (turf grass does not count as vegetation) or have overhead vegetated canopy. The outdoor space must be physically accessible and be one or more of the following: Pedestrian-oriented paving or turf area, Recreation-oriented paving or turf area, Garden space with a diversity of vegetation types, Garden space dedicated to community gardens or urban food production, Preserved or created habitat.",
  SSCR4:
    "OPTION 1: Percentile of Rainfall Events - In a manner best replicating natural site hydrology processes, retain on site the runoff from the associated percentile of regional or local rainfall events. 80th percentile 1 point; 85th percentile 2 points; 90th percentile 3 points. OPTION 2: Natural land cover conditions - Calculate the difference between the projected runoff volume under the proposed design conditions and the runoff volume under natural land cover conditions that existed prior to any disturbance.",
  SSCR5:
    "OPTION 1: Nonroof and roof (2 points) - Use any combination of the following strategies: Nonroof measures - Use existing plant material or install plants that provide shade over paving areas, provide shade with structures covered by energy generation systems, provide shade with architectural devices or structures, use paving materials with appropriate solar reflectance values. High-reflectance roof - Use roofing materials that have an SRI equal to or greater than the values in Table 1. Vegetated roof - Install a vegetated roof. OPTION 2: Parking under cover (1 point) - Place a minimum of 75% of parking spaces under cover.",
  SSCR6:
    "Meet uplight and light trespass requirements, using either the backlight-uplight-glare (BUG) method (Option 1) or the calculation method (Option 2). Uplight - Do not exceed the maximum luminaire uplight ratings or maximum percentages of total lumens emitted above horizontal. Light Trespass - Do not exceed the maximum luminaire backlight and glare ratings or maximum vertical illuminance at the lighting boundary.",
  WEPR1:
    "OPTION 1: No irrigation required - Show that the landscape does not require a permanent irrigation system beyond a maximum two-year establishment period. OPTION 2: Reduced irrigation - Reduce the project's landscape water requirement by at least 30% from the calculated baseline for the site's peak watering month. Reductions must be achieved through plant species selection and irrigation system efficiency, as calculated by the Environmental Protection Agency (EPA) WaterSense Water Budget Tool.",
  WEPR2:
    "Building Water Use - Reduce aggregate water consumption by 20% from the baseline. All newly installed toilets, urinals, private lavatory faucets, and showerheads that are eligible for labeling must be WaterSense labeled (or a local equivalent for projects outside the U.S.). Appliances - Install appliances, equipment, and processes within the project scope that meet the requirements listed in the Tables 2 & 3.",
  WEPR3:
    "Install permanent water meters that measure the total potable water use for the building and associated grounds. Meter data must be compiled into monthly and annual summaries; meter readings can be manual or automated. Commit to sharing with USGBC the resulting whole-project water usage data for a five-year period beginning on the date the project accepts LEED certification or typical occupancy, whichever comes first.",
  WECR1:
    "OPTION 1: No irrigation required (2 points) - Show that the landscape does not require a permanent irrigation system beyond a maximum two-year establishment period. OPTION 2: Reduced irrigation (1-2 points) - Reduce the project's landscape water requirement (LWR) by at least 50% from the calculated baseline for the site's peak watering month. Reductions must first be achieved through plant species selection and irrigation system efficiency as calculated in the Environmental Protection Agency (EPA) WaterSense Water Budget Tool.",
  WECR2:
    "Employ strategies for reducing indoor water use: 25% (1 pt.), 30% (2 pts.), 35% (3 pts.), 40% (4 pts.), 45% (5 pts.). AND Appliance and process water - Install equipment within the project scope that meets the minimum requirements in Table 2, 3, 4, or 5. One point is awarded for meeting all applicable requirements in any one table.",
  WECR3:
    "For cooling towers and evaporative condensers, conduct a one-time potable water analysis, in order to optimize cooling tower cycles. Measure and comply with the maximum concentrations for the control parameters in condenser water. Points for cooling tower cycles are as follows: Maximum number of cycles achieved without exceeding any filtration levels or affecting operation of condenser water system (up to maximum of 10 cycles) - (1 pt.) OR Achieve a minimum 10 cycles by increasing the level of treatment in condenser or make-up water - (2 pts.) OR Achieve the number of cycles for 1 point and use a minimum 20% recycled nonpotable water - (2 pts.).",
  WECR4:
    "Install permanent water meters for two or more of the following water subsystems, as applicable to the project: Irrigation, Indoor plumbing fixtures and fittings, Domestic hot water, Boiler with aggregate projected annual water use of 100,000 gallons or more, Reclaimed water, Other process water.",
  EAPR1:
    "Complete the following commissioning (Cx) process activities for mechanical, electrical, plumbing, and renewable energy systems and assemblies, in accordance with ASHRAE Guideline 0-2005 and ASHRAE Guideline 1.1–2007 for HVAC&R Systems. Develop the OPR, Develop a BOD, Review the OPR, BOD, and project design, Develop and implement a Cx plan, Confirm incorporation of Cx requirements into the construction documents, Develop construction checklists, Develop a system test procedure, Verify system test execution, Maintain an issues and benefits log throughout the Cx process, Prepare a final Cx process report.",
  EAPR2:
    "OPTION 1: Whole-building energy simulation - Demonstrate an improvement of 5% for new construction, 3% for major renovations, or 2% for core and shell projects in the proposed building performance rating compared with the baseline building performance rating. OPTION 2: Prescriptive compliance: ASHRAE 50% Advanced Energy Design Guide. OPTION 3: Prescriptive compliance: Advanced BuildingsTM Core PerformanceTM Guide.",
  EAPR3:
    "Meet updated 2024 minimum energy requirements as specified in the latest LEED v4.1 requirements.",
  EAPR4:
    "Install new or use existing building-level energy meters, or submeters that can be aggregated to provide building-level data representing total building energy consumption (electricity, natural gas, chilled water, steam, fuel oil, propane, biomass, etc.). Commit to sharing with USGBC the resulting energy consumption data and electrical demand data for a five-year period.",
  EAPR5:
    "Do not use chlorofluorocarbon (CFC)-based refrigerants in new heating, ventilating, air-conditioning, and refrigeration (HVAC&R) systems. When reusing existing HVAC&R equipment, complete a comprehensive CFC phase-out conversion before project completion.",
  EACR1:
    "Implement, or have in place a contract to implement, the following commissioning process activities in addition to those required under EA Prerequisite Fundamental Commissioning and Verification. The CxA must have documented commissioning process experience on at least two building projects with a similar scope of work. Enhanced systems commissioning (3-4 points) or Envelope commissioning (2 points).",
  EACR2:
    "Establish an energy performance target no later than the schematic design phase. The target must be established as kBtu per square foot-year (kW per square meter-year) of source energy use. OPTION 1: Whole Building Simulation (1-16 PTS.) - Analyze efficiency measures during the design process and account for the results in design decision making. Schools: 6% (1 pt.), 8% (2 pts.), 10% (3 pts.), 12% (4 pts.), 14%(5 pts), 16%(6 pts), 18% (7 pts.), 20% (8 pts), 22% (9 pts), 24% (10 pts), 26% (11 pts), 29% (12 pts), 32% (13 pts), 35% (14 pts.), 38% (15 pts.), 42% (16 pts.).",
  EACR3:
    "Comply with 2024 optimize energy performance update as specified in the latest LEED v4.1 requirements.",
  EACR4:
    "Install advanced energy metering for the following: all whole-building energy sources used by the building; and any individual energy end uses that represent 10% or more of the total annual consumption of the building. The advanced energy metering must have the following characteristics: Meters must be permanently installed, record at intervals of one hour or less, and transmit data to a remote location.",
  EACR5:
    "Design building and equipment for participation in demand response programs through load shedding or shifting. CASE 1: Demand response program available (2 points) - Participate in an existing demand response (DR) program. CASE 2: Demand response program not available (1 point) - Provide infrastructure to take advantage of future demand response programs or dynamic, real-time pricing programs.",
  EACR6:
    "Use renewable energy systems to offset building energy costs. Calculate the percentage of renewable energy with the following equation: % renewable energy = [Equivalent cost of usable energy produced by the renewable energy system / Total building annual energy cost]. Points are awarded according to percentage for renewable energy points: 1% (1 pt.), 5% (2 pts.), 10% (3 pts.).",
  EACR7:
    "OPTION 1: No refrigerants or low-impact refrigerants (1 point) - Do not use refrigerants, or use only refrigerants that have an ozone depletion potential (ODP) of zero and a global warming potential (GWP) of less than 50. OPTION 2: Calculation of refrigerant impact (1 point) - Select refrigerants that are used in HVAC&R equipment to minimize or eliminate the emission of compounds that contribute to ozone depletion and climate change.",
  EACR8:
    "Engage in a contract for qualified resources that have come online since January 1, 2005, for a minimum of five years, to be delivered at least annually. The contract must specify the provision of at least 50% or 100% of the project's energy from green power, carbon offsets, or renewable energy certificates (RECs). 50% (1 pt.), 100% (2 pts.).",
  MRPR1:
    "Provide dedicated areas accessible to waste haulers and building occupants for the collection and storage of recyclable materials for the entire building. Collection and storage areas may be separate locations. Recyclable materials must include mixed paper, corrugated cardboard, glass, plastics, and metals. Take appropriate measures for the safe collection, storage, and disposal of two of the following: batteries, mercury-containing lamps, and electronic waste.",
  MRPR2:
    "Develop and implement a construction and demolition waste management plan: Establish waste diversion goals for the project by identifying at least five materials (both structural and nonstructural) targeted for diversion, Specify whether materials will be separated or commingled and describe the diversion strategies planned for the project, Provide a final report detailing all major waste streams generated, including disposal and diversion rates.",
  MRCR1:
    "OPTION 1: Historic building reuse (5 points) - Maintain the existing building structure, envelope, and interior nonstructural elements of a historic building or contributing building in a historic district. OPTION 2: Renovation of abandoned or blighted building (5 points) - Maintain at least 50%, by surface area, of the existing building structure, enclosure, and interior structural elements. OPTION 3: Building and material reuse (2–4 points) - Reuse or salvage building materials from off site or on site as a percentage of the surface area. OPTION 4: Whole-building life-cycle assessment (3 points) - Conduct a life-cycle assessment of the project's structure and enclosure that demonstrates a minimum of 10% reduction, compared with a baseline building, in at least three of the six impact categories listed.",
  MRCR2:
    "OPTION 1: Environmental product declaration (EPD) (1 point) - Use at least 20 different permanently installed products sourced from at least five different manufacturers that meet one of the disclosure criteria below. Option 2: Embodied Carbon/LCA Optimization (1 point) - Use products that have a compliant embodied carbon optimization report or action plan separate from the LCA or EPD. Use at least 5 permanently installed products sourced from at least three different manufacturers.",
  MRCR3:
    "Use products sourced from at least three different manufacturers that meet at least one of the responsible sourcing and extraction criteria below for at least 15%, by cost, of the total value of permanently installed building products in the project (1 point). Use products sourced from at least five different manufacturers that meet at least one of the responsible sourcing and extraction criteria below for at least 30%, by cost, of the total value of permanently installed building products in the project (2 points).",
  MRCR4:
    "OPTION 1: Material Ingredient Reporting (1 point) - Use at least 20 different permanently installed products from at least five different manufacturers that use any of the following programs to demonstrate the chemical inventory of the product to at least 0.1% (1000 ppm). Option 2: Material Ingredient Optimization (1 point) - Use products that have a compliant material ingredient optimization report or action plan. Use at least 5 permanently installed products sourced from at least three different manufacturers.",
  MRCR5:
    "Recycle and/or salvage nonhazardous construction and demolition materials. Calculations can be by weight or volume but must be consistent throughout. OPTION 1: Diversion (1-2 points) - PATH 1: Divert 50% and Three Material Streams (1 point), PATH 2: Divert 75% and Four Material Streams (2 points). OPTION 2: Reduction of Total Waste Material (2 points) - Do not generate more than 2.5 pounds of construction waste per square foot of the building's floor area.",
  IEQPR1:
    "Meet the requirements for both ventilation and monitoring. Ventilation - Mechanically ventilated spaces: Meet the minimum requirements of ASHRAE Standard 62.1–2010, Sections 4–7, Ventilation for Acceptable Indoor Air Quality. Naturally ventilated spaces: Determine the minimum outdoor air opening and space configuration requirements using the natural ventilation procedure from ASHRAE Standard 62.1–2010. Monitoring - For mechanically ventilated spaces: Monitor outdoor air intake flow. For naturally ventilated spaces: Provide a direct exhaust airflow measurement device or automatic indication devices on all natural ventilation openings or monitor carbon dioxide (CO2) concentrations within each thermal zone.",
  IEQPR2:
    "Prohibit smoking inside the building. Prohibit smoking outside the building except in designated smoking areas located at least 25 feet (7.5 meters) from all entries, outdoor air intakes, and operable windows. Also prohibit smoking outside the property line in spaces used for business purposes. Signage must be posted within 10 feet (3 meters) of all building entrances indicating the no-smoking policy.",
  IEQPR3:
    "HVAC background noise - Achieve a maximum background noise level of 40 dBA from heating, ventilating, and air-conditioning (HVAC) systems in classrooms and other core learning spaces. Exterior noise - For high-noise sites (peak-hour Leq above 60 dBA during school hours), implement acoustic treatment and other measures to minimize noise intrusion from exterior sources. Reverberation time - Adhere to the following reverberation time requirements for classrooms and core learning spaces.",
  IEQCR1:
    "Comply with 3 strategies for 1 point or 6 strategies for 2 points: Strategy 1: Entryway Systems, Strategy 2: Interior Cross-Contamination Prevention, Strategy 3: Filtration of Outdoor Air, Strategy 4: Filtration of Recirculated Air, Strategy 5: Increased Ventilation 15%, Strategy 6: Increased Ventilation 30%, Strategy 7: Operable Windows, Strategy 8: Engineered Natural Ventilation, Strategy 9: Carbon Dioxide Monitoring, Strategy 10: Additional Source Control and Monitoring.",
  IEQCR2:
    "Use materials on the building interior (everything within the waterproofing membrane) that meet the low-emitting criteria below. Material Categories: 1) paints and coatings; 2) adhesives and sealants; 3) flooring; 4) wall panels; 5) ceilings; 6) insulation; 7) furniture; 8) composite wood. 2 product categories - 1 point, 3 product categories - 2 points, 4 product categories - 3 points, 5 product categories - 3 points + exemplary performance.",
  IEQCR3:
    "Develop and implement an indoor air quality (IAQ) management plan for the construction and preoccupancy phases of the building. The plan must address all of the following: During construction, meet or exceed all applicable recommended control measures of the Sheet Metal and Air Conditioning National Contractors Association (SMACNA) IAQ Guidelines for Occupied Buildings under Construction, Protect absorptive materials stored on-site and installed from moisture damage, Do not operate permanently installed air-handling equipment during construction unless filtration media with a minimum efficiency reporting value (MERV) of 8 are installed.",
  IEQCR4:
    "OPTION 1: Flush-Out (1 point) - Before occupancy: Install new filtration media and perform a building flush-out by supplying a total air volume of 14,000 cu. ft. of outdoor air per sq. ft. of gross floor area while maintaining an internal temperature of at least 60°F and no higher than 80°F and relative humidity no higher than 60%. OPTION 2: Air Testing (2 points) - After construction ends and before occupancy, conduct a baseline indoor air quality testing procedure consistent with the current versions of ASTM standard methods, EPA compendium methods, or ISO methods.",
  IEQCR5:
    "Thermal Comfort Design - OPTION 1: ASHRAE Standard 55-2010 - Design heating, ventilating, and air-conditioning (HVAC) systems and the building envelope to meet the requirements of ASHRAE Standard 55–2010, Thermal Comfort Conditions for Human Occupancy. OPTION 2: ISO and CEN Standards. AND Thermal Comfort Controls - Provide individual thermal comfort controls for at least 50% of individual occupant spaces. Provide group thermal comfort controls for all shared multi-occupant spaces.",
  IEQCR6:
    "OPTION 1: Lighting Control (1 point) - For at least 90% of individual occupant spaces, provide individual lighting controls that enable occupants to adjust the lighting to suit their individual tasks and preferences, with at least three lighting levels or scenes. OPTION 2: Lighting Quality (1 point) - Choose four of the following strategies: A. Use light fixtures with a luminance of less than 2,500 cd/m2 between 45 and 90 degrees from nadir, B. Use light sources with a CRI of 80 or higher, C. Use light sources that have a rated life of at least 24,000 hours, D. Use direct-only overhead lighting for 25% or less of the total connected lighting load, E. Meet surface reflectance thresholds, F. Select furniture finishes to meet reflectance thresholds, G. Meet ratio of average wall surface illuminance to average work plane illuminance, H. Meet ratio of average ceiling illuminance to work surface illuminance.",
  IEQCR7:
    "Provide manual or automatic (with manual override) glare-control devices for all regularly occupied spaces. OPTION 1: Simulation: Spatial Daylight Autonomy (2–3 points) - Demonstrate through annual computer simulations that spatial daylight autonomy300/50% (sDA300/50%) of at least 55% or 75% is achieved. OPTION 2: Simulation: Illuminance Calculations (1–2 points) - Demonstrate through computer modeling that illuminance levels will be between 300 lux and 3,000 lux for 9 a.m. and 3 p.m., both on a clear-sky day at the equinox. OPTION 3: Measurement (2-3 points) - Achieve illuminance levels between 300 lux and 3,000 lux for the floor area indicated.",
  IEQCR8:
    "Achieve a direct line of sight to the outdoors via vision glazing for 75% of all regularly occupied floor area. View glazing in the contributing area must provide a clear image of the exterior, not obstructed by frits, fibers, patterned glazing, or added tints that distort color balance. Additionally, 75% of all regularly occupied floor area must have at least two of the following four kinds of views: Multiple lines of sight to vision glazing in different directions at least 90 degrees apart, Views that include at least two of the following: flora, fauna, or sky; movement; and objects at least 25 feet from the exterior of the glazing, Unobstructed views located within the distance of three times the head height of the vision glazing, Views with a view factor of 3 or greater.",
  IEQCR9:
    "For all occupied spaces, meet two of the following: HVAC background noise, Sound Transmission, and/or Reverberation time. Meet all three for an exemplary performance point. HVAC Background Noise - Achieve maximum background noise levels from HVAC systems per 2015 ASHRAE Handbook-- HVAC Applications, Chapter 48, Table 1. Sound Transmission - Categorize all occupied spaces by use and desired level of acoustic privacy. Meet the composite sound transmission class (STCC) ratings or noise isolation class (NIC) listed in Table 1.",
  INCR1:
    "Document innovative strategies and exemplary performance. Projects may earn up to 5 points for innovative performance that exceeds the requirements of existing LEED credits, or for new strategies not specifically addressed by the LEED rating system. Each innovation credit must be documented with a detailed narrative explaining the strategy, implementation, and environmental benefit.",
  INCR2:
    "Include LEED AP with specialty on project team. At least one principal participant of the project team must be a LEED Accredited Professional (LEED AP) with a specialty designation. The LEED AP must be actively involved in the project and must be listed as a project team member in the LEED Online project.",
  RPCR1:
    "Achieve regional priority credits designated for location. Regional Priority Credits are credits that address geographically specific environmental priorities. Projects can earn up to 4 points for Regional Priority Credits. The specific credits that qualify as Regional Priority Credits vary by location and are determined by the USGBC regional councils and chapters.",
  RPCR2:
    "Achieve regional priority credits designated for location. Regional Priority Credits are credits that address geographically specific environmental priorities. Projects can earn up to 4 points for Regional Priority Credits. The specific credits that qualify as Regional Priority Credits vary by location and are determined by the USGBC regional councils and chapters.",
  RPCR3:
    "Achieve regional priority credits designated for location. Regional Priority Credits are credits that address geographically specific environmental priorities. Projects can earn up to 4 points for Regional Priority Credits. The specific credits that qualify as Regional Priority Credits vary by location and are determined by the USGBC regional councils and chapters.",
  RPCR4:
    "Achieve regional priority credits designated for location. Regional Priority Credits are credits that address geographically specific environmental priorities. Projects can earn up to 4 points for Regional Priority Credits. The specific credits that qualify as Regional Priority Credits vary by location and are determined by the USGBC regional councils and chapters.",
};

class LeedTrackerSeeder {
  buildFromCategories(categories) {
    return (categories || []).map((cat) => ({
      categoryCode: cat.categoryCode,
      categoryName: cat.categoryName,
      points: Number(cat.points) || 0,
      credits: (cat.credits || []).map((cr) => ({
        creditCode: cr.creditCode,
        creditName: cr.creditName,
        points: Number(cr.points) || 0,
        assignedTo: "",
        comments: "",
        requirement:
          REQUIREMENTS[cr.creditCode] || `Comply with ${cr.creditName}.`,
        points_achieved: 0,
      })),
    }));
  }

  async fetchCategories(token) {
    const res = await serviceCommunicator.get({
      service: "config-service",
      endpoint: "/categories",
      token,
    });
    return res?.data?.data || res?.data || [];
  }

  async seedForProject(projectId, organizationId, token) {
    try {
      const categories = await this.fetchCategories(token);
      const payload = this.buildFromCategories(categories);

      const doc = await LeedTracker.findOneAndUpdate(
        { projectId },
        { projectId, organizationId, categories: payload },
        { upsert: true, new: true }
      );

      logger.info("LEED tracker seeded", {
        projectId,
        categories: payload.length,
      });
      return doc;
    } catch (e) {
      logger.error("Failed to seed LEED tracker", e);
      throw e;
    }
  }
}

module.exports = new LeedTrackerSeeder();
