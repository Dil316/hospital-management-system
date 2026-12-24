// PM-07: only PDF, JPG or PNG, up to 5 MB, saved with a random name outside any public folder.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { uploadDir } = require('../config/env');
const { ValidationError } = require('../utils/errors');

const TYPES = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(uploadDir, 'patients', String(Number(req.params.id)));
    fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
  },
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + TYPES[file.mimetype]),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    TYPES[file.mimetype] ? cb(null, true) : cb(new ValidationError('Only PDF, JPG or PNG files can be uploaded.')),
}).single('file');

// Checks the file's first bytes too, so a renamed file cannot pretend to be a PDF or image.
const SIGNATURES = { 'application/pdf': '25504446', 'image/jpeg': 'ffd8ff', 'image/png': '89504e47' };

module.exports = (req, res, next) =>
  upload(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return next(new ValidationError('The file is larger than 5 MB.'));
    if (err) return next(err);
    if (!req.file) return next(new ValidationError('Choose a file to upload.'));
    const head = Buffer.alloc(4);
    const fd = fs.openSync(req.file.path, 'r');
    fs.readSync(fd, head, 0, 4, 0);
    fs.closeSync(fd);
    if (!head.toString('hex').startsWith(SIGNATURES[req.file.mimetype])) {
      fs.unlink(req.file.path, () => {});
      return next(new ValidationError('The file content does not match its type.'));
    }
    next();
  });
