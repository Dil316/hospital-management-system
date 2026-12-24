const userService = require('../services/userService');

module.exports = {
  async list(req, res) {
    const { page, limit, search } = req.query;
    const { rows, total } = await userService.list({ search, limit, offset: (page - 1) * limit });
    res.json({ success: true, data: rows, meta: { page, limit, total } });
  },
  async roles(req, res) {
    res.json({ success: true, data: await userService.roles() });
  },
  async get(req, res) {
    res.json({ success: true, data: await userService.get(req.params.id) });
  },
  async create(req, res) {
    res.status(201).json({ success: true, data: await userService.create(req, req.body) });
  },
  async update(req, res) {
    res.json({ success: true, data: await userService.update(req, req.params.id, req.body) });
  },
  async setStatus(req, res) {
    res.json({ success: true, data: await userService.setStatus(req, req.params.id, req.body.isActive) });
  },
  async resetPassword(req, res) {
    await userService.resetPassword(req, req.params.id, req.body.newPassword);
    res.json({ success: true, data: null, message: 'Password reset.' });
  },
};
