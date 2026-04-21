import mysql2 from 'mysql2/promise';

export const DBPoolRequest = mysql2.createPool({
    host: "mysql",
    user: "root",
    password: "rootpass",
    database: "vacations_db",
    port: 3306,
    multipleStatements: true,
    connectionLimit: 10
});