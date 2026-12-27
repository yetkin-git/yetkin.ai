/**
 * Junior okul segmenti.
 * Junior ortaokuldur. Yetişkin Akademi kayıt defterine yazılmaz.
 * Doğum yılı penceresinin çalışma zamanı evi Junior profilinde `juniorBirthYearBounds` durur.
 */

export const JUNIOR_SCHOOL_SEGMENT = {
  id: "JUNIOR",
  label: "Ortaokul",
  grades: [5, 6, 7, 8],
  gradeMin: 5,
  gradeMax: 8,
  ageMin: 10,
  ageMax: 14,
} as const;
