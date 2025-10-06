function getCategoryFromCreditCode(creditCode) {
  if (!creditCode || typeof creditCode !== "string") return "GEN";
  const match = creditCode.toUpperCase().match(/^([A-Z]{2,3})/);
  return match ? match[1] : "GEN";
}

function isPrerequisite(creditCode) {
  if (!creditCode) return false;
  const code = creditCode.toUpperCase();
  return code.includes("PREQ") || code.includes("PR") || code.includes("P:");
}

function getTypology() {
  return "Schools";
}

module.exports = {
  getCategoryFromCreditCode,
  isPrerequisite,
  getTypology,
};


