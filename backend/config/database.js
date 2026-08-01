const { Pool } = require('pg');
require('dotenv').config();

const UPSERT_CONFLICT_TARGETS = {
  conversation_users: '(user_id, conversation_type, conversation_id)',
  student_classes: '(class_id, student_id)',
  subject_attendance_summary: '(student_id, subject_id)',
  InternalMarks: '(student_id, subject_id, type)',
  internalmarks: '(student_id, subject_id, type)',
  '"InternalMarks"': '(student_id, subject_id, type)',
};

const INTERVAL_UNITS = {
  MINUTE: 'minute',
  DAY: 'day',
  WEEK: 'week',
  MONTH: 'month',
  YEAR: 'year',
};

function readNumberEnv(name, fallback) {
  const rawValue = process.env[name];
  const parsedValue = Number(rawValue);
  return Number.isFinite(parsedValue) ? parsedValue : fallback;
}

function formatPgError(error) {
  if (!error) {
    return { message: 'Unknown PostgreSQL error' };
  }

  const details = {
    name: error.name,
    message: error.message,
    code: error.code,
    errno: error.errno,
    syscall: error.syscall,
    address: error.address,
    port: error.port,
    hostname: error.hostname,
  };

  if (Array.isArray(error.errors) && error.errors.length) {
    details.errors = error.errors.map((nestedError) => ({
      message: nestedError?.message,
      code: nestedError?.code,
      errno: nestedError?.errno,
      syscall: nestedError?.syscall,
      address: nestedError?.address,
      port: nestedError?.port,
      hostname: nestedError?.hostname,
    }));
  }

  if (error.cause) {
    details.cause = {
      message: error.cause.message,
      code: error.cause.code,
      errno: error.cause.errno,
      syscall: error.cause.syscall,
      address: error.cause.address,
      port: error.cause.port,
      hostname: error.cause.hostname,
    };
  }

  return details;
}

function buildPgConfig() {
  const connectionString =
    process.env.DB_URL ||
    process.env.DATABASE_URL ||
    process.env.SUPABASE_DB_URL ||
    null;

  const sslDisabled = String(process.env.DB_SSL || '').toLowerCase() === 'false';
  const ssl = sslDisabled ? false : { rejectUnauthorized: false };
  const connectionTimeoutMillis = readNumberEnv('DB_CONNECT_TIMEOUT_MS', 5000);
  const idleTimeoutMillis = readNumberEnv('DB_IDLE_TIMEOUT_MS', 30000);
  const queryTimeoutMillis = readNumberEnv('DB_QUERY_TIMEOUT_MS', 15000);
  const familyValue = String(process.env.DB_IP_FAMILY || '').trim();
  const family =
    familyValue === '4' || familyValue === '6'
      ? Number(familyValue)
      : undefined;
  const baseConfig = {
    ssl,
    max: 10,
    connectionTimeoutMillis,
    idleTimeoutMillis,
    query_timeout: queryTimeoutMillis,
    keepAlive: true,
  };

  if (family) {
    baseConfig.family = family;
  }

  if (connectionString) {
    return {
      ...baseConfig,
      connectionString,
    };
  }

  return {
    ...baseConfig,
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  };
}

function convertQuestionPlaceholders(sql) {
  let index = 1;
  let inSingle = false;
  let inDouble = false;
  let converted = '';

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      converted += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      converted += ch;
      continue;
    }

    if (ch === '?' && !inSingle && !inDouble) {
      converted += `$${index}`;
      index += 1;
    } else {
      converted += ch;
    }
  }

  return converted;
}

function rewriteShowColumns(sql, params) {
  const match = sql.trim().match(/^SHOW\s+COLUMNS\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+LIKE\s+\?;?$/i);
  if (!match) return null;

  const tableName = match[1].toLowerCase();
  const columnName = params?.[0];
  const rewritten = `
    SELECT column_name AS field
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ?
      AND column_name = ?
  `;
  return {
    sql: rewritten,
    params: [tableName, columnName],
  };
}

function rewriteOnDuplicateKey(sql) {
  if (!/ON\s+DUPLICATE\s+KEY\s+UPDATE/i.test(sql)) return sql;

  const tableMatch = sql.match(/INSERT\s+INTO\s+([^\s(]+)/i);
  const rawTableName = tableMatch?.[1] || '';
  const tableName = rawTableName.replace(/`/g, '"');
  const normalizedTable = tableName.toLowerCase();
  const conflictTarget =
    UPSERT_CONFLICT_TARGETS[tableName] ||
    UPSERT_CONFLICT_TARGETS[normalizedTable] ||
    UPSERT_CONFLICT_TARGETS[rawTableName];

  if (!conflictTarget) {
    throw new Error(`Unsupported ON DUPLICATE KEY UPDATE table: ${rawTableName}`);
  }

  const parts = sql.split(/ON\s+DUPLICATE\s+KEY\s+UPDATE/i);
  if (parts.length !== 2) {
    return sql;
  }

  const insertPart = parts[0].trim().replace(/;$/, '');
  const updatePart = parts[1]
    .trim()
    .replace(/VALUES\(([^)]+)\)/gi, 'EXCLUDED.$1')
    .replace(/;$/, '');

  return `${insertPart} ON CONFLICT ${conflictTarget} DO UPDATE SET ${updatePart}`;
}

function rewriteMysqlFunctions(sql) {
  let next = sql;

  next = next.replace(/`/g, '"');
  next = next.replace(/(?<!")\binternalmarks\b(?!")/gi, '"InternalMarks"');
  next = next.replace(/IFNULL\s*\(/gi, 'COALESCE(');
  next = next.replace(
    /\bIF\s*\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^)]+?)\s*\)/gi,
    'CASE WHEN $1 THEN $2 ELSE $3 END'
  );
  next = next.replace(/\bNOW\(\)/gi, 'CURRENT_TIMESTAMP');
  next = next.replace(/UTC_TIMESTAMP\(\)/gi, 'CURRENT_TIMESTAMP');
  next = next.replace(/CURDATE\(\)/gi, 'CURRENT_DATE');
  next = next.replace(/FROM\s+DUAL/gi, '');
  next = next.replace(
    /CAST\(([^)]+?)\s+AS\s+UNSIGNED\)/gi,
    (_match, expression) => {
      const value = String(expression || '').trim();
      return `(CASE WHEN TRIM((${value})::text) ~ '^[0-9]+$' THEN TRIM((${value})::text)::INTEGER ELSE 0 END)`;
    }
  );
  next = next.replace(/FORMAT\(([^,]+),\s*'MMM'\)/gi, "TO_CHAR($1, 'Mon')");
  next = next.replace(/YEAR\(([^)]+)\)/gi, 'EXTRACT(YEAR FROM $1)');
  next = next.replace(/MONTH\(([^)]+)\)/gi, 'EXTRACT(MONTH FROM $1)');
  next = next.replace(/INSERT\s+IGNORE\s+INTO/gi, 'INSERT INTO');
  next = next.replace(
    /DATE_SUB\(([\w.]+),\s*INTERVAL\s*WEEKDAY\(\1\)\s*DAY\)/gi,
    '($1::date - (((EXTRACT(DOW FROM $1)::int + 6) % 7) * INTERVAL \'1 day\'))'
  );

  next = rewriteOnDuplicateKey(next);

  return next;
}

function rewriteDateIntervals(sql) {
  return sql.replace(
    /DATE_(ADD|SUB)\(\s*([^,]+?)\s*,\s*INTERVAL\s+(\$\d+|\d+)\s+(MINUTE|DAY|WEEK|MONTH|YEAR)\s*\)/gi,
    (match, operation, baseExpression, amountExpression, unit) => {
      const normalizedUnit = INTERVAL_UNITS[String(unit || '').toUpperCase()];
      if (!normalizedUnit) {
        return match;
      }

      const operator = String(operation || '').toUpperCase() === 'SUB' ? '-' : '+';
      const amount = /^\$\d+$/.test(amountExpression)
        ? `(${amountExpression})::int`
        : Number.parseInt(amountExpression, 10);

      if (Number.isNaN(amount)) {
        return match;
      }

      return `(${baseExpression.trim()} ${operator} (${amount} * INTERVAL '1 ${normalizedUnit}'))`;
    }
  );
}

function applyCompatibility(sql, params) {
  const showColumnsRewrite = rewriteShowColumns(sql, params);
  const effectiveSql = showColumnsRewrite ? showColumnsRewrite.sql : sql;
  const effectiveParams = showColumnsRewrite ? showColumnsRewrite.params : params;

  let rewritten = rewriteMysqlFunctions(effectiveSql);
  rewritten = convertQuestionPlaceholders(rewritten);
  rewritten = rewriteDateIntervals(rewritten);

  const hadInsertIgnore = /INSERT\s+IGNORE\s+INTO/i.test(sql);
  if (hadInsertIgnore && !/ON\s+CONFLICT/i.test(rewritten)) {
    rewritten = `${rewritten.trim().replace(/;$/, '')} ON CONFLICT DO NOTHING`;
  }

  return { sql: rewritten, params: effectiveParams };
}

function appendReturningId(sql) {
  if (!/^\s*INSERT\b/i.test(sql)) return sql;
  if (/\bRETURNING\b/i.test(sql)) return sql;
  const trimmed = sql.trim().replace(/;$/, '');
  return `${trimmed} RETURNING id`;
}

function toMysqlCompatibleResult(pgResult, queryText) {
  const command = (pgResult?.command || '').toUpperCase();
  if (command === 'SELECT' || command === 'WITH' || command === 'SHOW') {
    return pgResult.rows || [];
  }

  if (command === 'INSERT' || command === 'UPDATE' || command === 'DELETE') {
    const header = {
      affectedRows: pgResult.rowCount || 0,
      insertId: null,
      changedRows: pgResult.rowCount || 0,
    };

    if (command === 'INSERT' && pgResult.rows?.length) {
      const insertedRow = pgResult.rows[0];
      if (insertedRow && Object.prototype.hasOwnProperty.call(insertedRow, 'id')) {
        header.insertId = insertedRow.id;
      }
    }

    return header;
  }

  return pgResult.rows || [];
}

async function executePgQuery(executor, query, params = []) {
  const { sql, params: compatibleParams } = applyCompatibility(query, params);
  const sqlWithReturn = appendReturningId(sql);

  let result;
  try {
    result = await executor.query(sqlWithReturn, compatibleParams);
  } catch (error) {
    const isInsert = /^\s*INSERT\b/i.test(sql);
    const returnIdFailure =
      isInsert &&
      /column "id" does not exist/i.test(error.message || '') &&
      sqlWithReturn !== sql;

    if (!returnIdFailure) {
      throw error;
    }

    result = await executor.query(sql, compatibleParams);
  }

  return [toMysqlCompatibleResult(result, sql), result.fields || []];
}

let pgPool;
let poolAdapter;
let poolInitializationPromise;

function createConnectionAdapter(client) {
  return {
    query: (query, params = []) => executePgQuery(client, query, params),
    execute: (query, params = []) => executePgQuery(client, query, params),
    beginTransaction: async () => {
      await client.query('BEGIN');
    },
    commit: async () => {
      await client.query('COMMIT');
    },
    rollback: async () => {
      await client.query('ROLLBACK');
    },
    release: () => client.release(),
  };
}

const connectDB = async () => {
  if (poolAdapter) {
    return poolAdapter;
  }

  if (!poolInitializationPromise) {
    poolInitializationPromise = (async () => {
      const nextPool = new Pool(buildPgConfig());
      nextPool.on('error', (error) => {
        console.error('PostgreSQL pool error:', formatPgError(error));
      });

      try {
        await nextPool.query('SELECT 1');
        console.log('Connected to PostgreSQL database');

        pgPool = nextPool;
        poolAdapter = {
          query: (query, params = []) => executePgQuery(pgPool, query, params),
          execute: (query, params = []) => executePgQuery(pgPool, query, params),
          getConnection: async () => {
            const client = await pgPool.connect();
            return createConnectionAdapter(client);
          },
        };

        return poolAdapter;
      } catch (error) {
        try {
          await nextPool.end();
        } catch (shutdownError) {
          console.error('PostgreSQL pool shutdown error:', formatPgError(shutdownError));
        }

        pgPool = undefined;
        poolAdapter = undefined;
        throw error;
      } finally {
        poolInitializationPromise = null;
      }
    })();
  }

  return poolInitializationPromise;
};

const executeQuery = async (query, params = []) => {
  try {
    const pool = await connectDB();
    return await pool.query(query, params);
  } catch (error) {
    console.error('Query execution error:', formatPgError(error));
    throw error;
  }
};

module.exports = { connectDB, executeQuery };
