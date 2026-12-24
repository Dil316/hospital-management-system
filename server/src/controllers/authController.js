const authService = require('../services/authService');
const auditService = require('../services/auditService');
const { issueToken, clearToken } = require('../utils/token');

module.exports = {
  async login(req, res) {
    const user = await authService.login(req, req.body.username, req.body.password);
    issueToken(res, user);
    res.json({ success: true, data: { id: user.user_id, name: user.full_name, role: user.role_name, username: user.username } });
  },

  async logout(req, res) {
    if (req.user) await auditService.log(req, { action: 'LOGOUT', tableName: 'users', recordId: req.user.id });
    clearToken(res);
    res.json({ success: true, data: null });
  },

  me(req, res) {
    res.json({ success: true, data: req.user });
  },

  async changePassword(req, res) {
    await authService.changePassword(req, req.body.currentPassword, req.body.newPassword);
    res.json({ success: true, data: null, message: 'Password changed.' });
  },
};
