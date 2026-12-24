const auditService = require('../services/auditService');

module.exports = {
  async list(req, res) {
    const { page, limit, ...filters } = req.query;
    const { rows, total } = await auditService.list({ ...filters, limit, offset: (page - 1) * limit });
    res.json({ success: true, data: rows, meta: { page, limit, total } });
  },
};
