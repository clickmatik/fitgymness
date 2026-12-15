/**
 * Real Open Food Facts v3 product response (trimmed to the fields we read), captured
 * 2026-12-15 for barcode 8480000057105.
 * Data © Open Food Facts contributors, https://openfoodfacts.org — Open Database License (ODbL).
 */
export const OFF_PRODUCT_PAVO = {
  "code": "8480000057105",
  "status": "success",
  "result": {
    "id": "product_found"
  },
  "product": {
    "code": "8480000057105",
    "product_name": "Pechuga de Pavo Cocida 92%",
    "product_name_es": "Pechuga de Pavo Cocida 92%",
    "brands": "MERCADONA",
    "quantity": "200g",
    "serving_size": "1 portion (100 g)",
    "serving_quantity": 100,
    "serving_quantity_unit": "g",
    "nutriments": {
      "energy-kcal_100g": 89,
      "energy-kj_100g": 394.9,
      "proteins_100g": 19.5,
      "carbohydrates_100g": 0.9,
      "fat_100g": 1.3
    }
  }
} as const;

/** Real v3 "not found" response (HTTP 404), captured the same day. */
export const OFF_PRODUCT_NOT_FOUND = { code: '8480000999992', status: 'failure', result: { id: 'product_not_found' } } as const;
