const { query } = require('../config/db');

module.exports = {
  // Search for prescribing (MR-03). Stock levels are added in Increment 4.
  search: (text) =>
    query(
      `SELECT medicine_id, name, generic_name, form, strength, unit_price FROM medicines
        WHERE is_active = 1 AND (name LIKE ? OR generic_name LIKE ?) ORDER BY name LIMIT 20`,
      [`%${text || ''}%`, `%${text || ''}%`]
    ),
  activeIds: async (ids) =>
    (await query(`SELECT medicine_id FROM medicines WHERE is_active = 1 AND medicine_id IN (${ids.map(() => '?').join(',')})`, ids))
      .map((r) => r.medicine_id),
};
