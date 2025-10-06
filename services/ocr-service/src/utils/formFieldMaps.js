const { getCategoryFromCreditCode, isPrerequisite } = require("./bdcSchoolsCredits");

function getDefaultFieldsForCredit(creditCode) {
  const category = getCategoryFromCreditCode(creditCode);
  const base = [
    { key: "project_name", label: "Project Name" },
    { key: "project_number", label: "Project Number" },
    { key: "typology", label: "Typology" },
    { key: "credit_code", label: "Credit Code" },
  ];

  const prereq = [
    { key: "prerequisite_confirmation", label: "Prerequisite Confirmation" },
  ];

  const categorySpecific = {
    IEQ: [{ key: "iaq_strategy", label: "IAQ Strategy" }],
    EA: [{ key: "energy_model_summary", label: "Energy Model Summary" }],
    WE: [{ key: "water_calc_summary", label: "Water Calculation Summary" }],
    MR: [{ key: "materials_scope", label: "Materials Scope" }],
    SS: [{ key: "site_strategy", label: "Site Strategy" }],
    LT: [{ key: "transportation_strategy", label: "Transportation Strategy" }],
    IN: [{ key: "innovation_strategy", label: "Innovation Strategy" }],
  }[category] || [];

  return base.concat(categorySpecific).concat(isPrerequisite(creditCode) ? prereq : []);
}

function mergeFormFields(gptFields, creditCode, projectCtx) {
  const defaults = getDefaultFieldsForCredit(creditCode).map((f) => ({ key: f.key, value: "" }));
  const provided = Array.isArray(gptFields?.fields) ? gptFields.fields : [];
  const mergedMap = new Map();

  defaults.forEach((f) => mergedMap.set(f.key, f.value));
  provided.forEach((f) => {
    if (f && f.key) mergedMap.set(f.key, f.value || "");
  });

  // Populate common context
  if (projectCtx) {
    if (projectCtx.projectName) mergedMap.set("project_name", projectCtx.projectName);
    if (projectCtx.projectNumber) mergedMap.set("project_number", projectCtx.projectNumber);
    mergedMap.set("credit_code", creditCode);
    mergedMap.set("typology", projectCtx.projectType || "Schools");
  }

  return Array.from(mergedMap.entries()).map(([key, value]) => ({ key, value }));
}

module.exports = { getDefaultFieldsForCredit, mergeFormFields };


