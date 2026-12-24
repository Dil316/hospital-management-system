// Express app: security headers, JSON, cookies, routes, error handler.
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { clientOrigin, serveClient, trustProxy } = require('./config/env');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const { NotFoundError } = require('./utils/errors');

const app = express();

app.set('trust proxy', trustProxy); // behind Nginx in production (HMS-05 section 8.4)
if (serveClient) require('./serveClient').headers(app);
else app.use(helmet());
app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.use('/api/v1', routes);
if (serveClient) require('./serveClient').pages(app);
app.use((req, res, next) => next(new NotFoundError()));
app.use(errorHandler);

module.exports = app;
