import dotenv from 'dotenv';

dotenv.config({
  path: '../.env'
})

type Config = {
  clientOrigin: string,
  port: number,
  mysql: {
    host: string,
    port: number,
    database: string,
    user: string,
    password: string,
    rootPassword: string
  }
}

const clientOrigin = process.env["CLIENT_ORIGIN"]
const port = process.env["PORT"]
const mysqlHost = process.env["MYSQL_HOST"]
const mysqlPort = process.env["MYSQL_PORT"]
const mysqlDatabse = process.env["MYSQL_DATABASE"]
const mysqlUser = process.env["MYSQL_USER"]
const mysqlPassword = process.env["MYSQL_PASSWORD"]
const mysqlRootPassword = process.env["MYSQL_ROOT_PASSWORD"]

if (clientOrigin === undefined || clientOrigin === ''
  || port === undefined || port === ''
  || mysqlHost === undefined || mysqlHost === ''
  || mysqlPort === undefined || mysqlPort === ''
  || mysqlDatabse === undefined || mysqlDatabse === ''
  || mysqlUser === undefined || mysqlUser === ''
  || mysqlPassword === undefined || mysqlPassword === ''
  || mysqlRootPassword === undefined || mysqlRootPassword === '') {
  throw new Error('missing environment variable');
}

const portNumber = Number(port);
if (!Number.isInteger((portNumber)) || portNumber < 1 || portNumber > 65535) {
  throw new Error('PORT must be integer from 1 to 65535');
}

const mysqlPortNumber = Number(mysqlPort);
if (!Number.isInteger((mysqlPortNumber)) || mysqlPortNumber < 1 || mysqlPortNumber > 65535) {
  throw new Error('PORT must be integer from 1 to 65535');
}

export const config: Config = {
  clientOrigin: clientOrigin,
  port: portNumber,
  mysql: {
    host: mysqlHost,
    port: mysqlPortNumber,
    database: mysqlDatabse,
    user: mysqlUser,
    password: mysqlPassword,
    rootPassword: mysqlRootPassword
  }
}
