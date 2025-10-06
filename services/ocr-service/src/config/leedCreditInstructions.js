const leedCreditInstructions = {
  IEQPR1: `For LEED Indoor Environmental Quality Prerequisite 1 (Minimum Indoor Air Quality Performance), specifically look for:
    - Ventilation standard compliance (ASHRAE 62.1-2010 or equivalent)
    - System types and configurations
    - Zone outdoor air rates (cfm/person or cfm/sq ft)
    - Global outdoor air rates and total air flow calculations
    - Unmet load hours documentation
    - Demand control ventilation (DCV) systems and CO2 monitoring
    - Economizer controls and operation sequences
    - Energy recovery ventilation (ERV) systems and effectiveness
    - Filtration systems with MERV ratings (minimum MERV 13 preferred)
    - Air handling unit specifications and outdoor air percentages`,

  IEQCR1: `For LEED Indoor Environmental Quality Credit 1 (Enhanced Indoor Air Quality), analyze for:
    - Enhanced ventilation rates above minimum requirements
    - Advanced filtration systems (MERV 13 or higher)
    - Natural ventilation systems and controls
    - Indoor air quality monitoring systems
    - Pollutant source control measures`,

  IEQCR2: `For LEED Indoor Environmental Quality Credit 2 (Increased Ventilation), analyze for:
    - Ventilation rates exceeding ASHRAE 62.1 by 30%
    - Outdoor air flow calculations and verification
    - Naturally ventilated spaces and control strategies
    - Mixed-mode ventilation systems
    - Air change effectiveness measures`,

  IEQCR3: `For LEED Indoor Environmental Quality Credit 3 (Construction Indoor Air Quality), analyze for:
    - HVAC system components and layouts
    - Air handling unit locations and specifications
    - Ductwork routing and filtration systems
    - Outdoor air intake positioning
    - Return air pathways
    - Any temporary ventilation provisions during construction`,

  EQC4: `For LEED Indoor Environmental Quality Credit 4 (Low-Emitting Materials), analyze for:
    - Material specifications and locations
    - Flooring material types and coverage areas
    - Wall finish materials and applications
    - Ceiling material specifications
    - Furniture and built-in component locations`,

  EQC6: `For LEED Indoor Environmental Quality Credit 6 (Controllability of Systems), analyze for:
    - Individual control zones and their boundaries
    - Lighting control locations and coverage
    - Temperature control zones and thermostats
    - Natural ventilation controls and openings
    - Individual workspace layouts and control access`,

  EQC7: `For LEED Indoor Environmental Quality Credit 7 (Thermal Comfort), analyze for:
    - Thermal zones and their boundaries
    - HVAC system layouts and capacity
    - Workstation layouts and occupancy patterns
    - Window locations and solar heat gain considerations
    - Insulation details and thermal bridge locations`,

  EQC8: `For LEED Indoor Environmental Quality Credit 8 (Daylight and Views), analyze for:
    - Window locations, sizes, and orientations
    - Daylight penetration zones and calculations
    - View access from workstations
    - Interior layouts affecting daylight distribution
    - Shading devices and light control systems`,
};

module.exports = { leedCreditInstructions };
