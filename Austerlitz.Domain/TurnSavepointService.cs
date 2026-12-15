using Austerlitz.DAL;
using System;
using System.Collections.Generic;
using System.Data.SqlClient;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace Austerlitz.Domain
{
    public sealed class TurnSavepointListItem
    {
        public string SavepointId { get; set; }
        public int Number { get; set; }
    }

    public class TurnSavepointService
    {
        public const int MaxSavepointNumber = 999;

        private static readonly Regex BaseTurnPattern = new Regex(
            @"^\d{3}[A-Za-z][A-Za-z]{3}\d{4}$",
            RegexOptions.CultureInvariant | RegexOptions.Compiled);

        private static readonly Regex SavepointPattern = new Regex(
            @"^(?<base>\d{3}[A-Za-z][A-Za-z]{3}\d{4})_(?<number>[1-9]\d{0,2})$",
            RegexOptions.CultureInvariant | RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private const string WidenTurnIdSql = @"
DECLARE @name sysname;
DECLARE @sql nvarchar(max);
DECLARE turn_tables CURSOR LOCAL FAST_FORWARD FOR
SELECT t.name
FROM sys.columns AS col
INNER JOIN sys.tables AS t ON t.object_id = col.object_id
INNER JOIN sys.types AS ty ON ty.user_type_id = col.user_type_id
WHERE col.name = N'TurnId'
  AND ty.name = N'varchar'
  AND col.max_length < 20
  AND SCHEMA_NAME(t.schema_id) = N'dbo';

OPEN turn_tables;
FETCH NEXT FROM turn_tables INTO @name;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'ALTER TABLE dbo.' + QUOTENAME(@name) + N' ALTER COLUMN TurnId varchar(20) NOT NULL;';
    EXEC sp_executesql @sql;
    FETCH NEXT FROM turn_tables INTO @name;
END
CLOSE turn_tables;
DEALLOCATE turn_tables;";

        public static bool IsBaseTurnId(string turnId)
        {
            return BaseTurnPattern.IsMatch(turnId ?? string.Empty);
        }

        public static bool IsSavepoint(string turnId)
        {
            string baseTurnId;
            int number;
            return TryParse(turnId, out baseTurnId, out number);
        }

        public static bool TrySavepointIdFromFileName(string fileName, out string savepointId)
        {
            savepointId = null;
            if (string.IsNullOrWhiteSpace(fileName))
            {
                return false;
            }

            var name = fileName.Trim().Trim('"');
            var slash = Math.Max(name.LastIndexOf('/'), name.LastIndexOf('\\'));
            if (slash >= 0 && slash < name.Length - 1)
            {
                name = name.Substring(slash + 1);
            }

            if (!name.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            var stem = name.Substring(0, name.Length - 5);
            string baseTurnId;
            int number;
            if (!TryParse(stem, out baseTurnId, out number))
            {
                return false;
            }

            savepointId = baseTurnId + "_" + number.ToString(CultureInfo.InvariantCulture);
            return true;
        }

        public IList<TurnSavepointListItem> List(string turnId)
        {
            var baseTurnId = RequireBaseTurnId(turnId);
            using (var db = Open())
            {
                return ReadSavepoints(db, baseTurnId);
            }
        }

        public string Create(string turnId)
        {
            var baseTurnId = RequireBaseTurnId(turnId);
            using (var db = Open())
            {
                EnsureTurnIdWidth(db);
                RequireStoredTurn(db, baseTurnId);

                var nextNumber = 1;
                var existing = ReadSavepoints(db, baseTurnId);
                if (existing.Count > 0)
                {
                    nextNumber = existing.Max(x => x.Number) + 1;
                }

                if (nextNumber > MaxSavepointNumber)
                {
                    throw new InvalidOperationException("Turn " + baseTurnId + " already has " + MaxSavepointNumber + " savepoints.");
                }

                var savepointId = baseTurnId + "_" + nextNumber.ToString(CultureInfo.InvariantCulture);
                CopyTurn(db, baseTurnId, savepointId);
                return savepointId;
            }
        }

        public string Restore(string selectedTurnId, string savepointId)
        {
            var baseTurnId = RequireBaseTurnId(selectedTurnId);
            string parsedBase;
            int number;
            if (!TryParse(savepointId, out parsedBase, out number))
            {
                throw new InvalidOperationException("Savepoint id is not valid.");
            }

            if (!string.Equals(parsedBase, baseTurnId, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("This savepoint belongs to turn " + parsedBase + ". Select that turn first.");
            }

            using (var db = Open())
            {
                EnsureTurnIdWidth(db);
                var stored = ReadSavepoints(db, baseTurnId)
                    .FirstOrDefault(x => x.Number == number);
                if (stored == null)
                {
                    throw new InvalidOperationException(
                        "Savepoint " + baseTurnId + "_" + number.ToString(CultureInfo.InvariantCulture) + " is not stored for this turn.");
                }

                CopyTurn(db, stored.SavepointId, baseTurnId);
                return stored.SavepointId;
            }
        }

        public void DeleteSavepoint(string savepointId)
        {
            string baseTurnId;
            int number;
            if (!TryParse(savepointId, out baseTurnId, out number))
            {
                throw new InvalidOperationException("Refusing to delete a turn that is not a savepoint.");
            }

            using (var db = Open())
            {
                var stored = ReadSavepoints(db, baseTurnId)
                    .FirstOrDefault(x => x.Number == number);
                if (stored == null)
                {
                    return;
                }

                DeleteTurnRows(db, stored.SavepointId);
            }
        }

        private static bool TryParse(string turnId, out string baseTurnId, out int number)
        {
            baseTurnId = null;
            number = 0;
            var match = SavepointPattern.Match(turnId ?? string.Empty);
            if (!match.Success)
            {
                return false;
            }

            baseTurnId = match.Groups["base"].Value;
            return int.TryParse(match.Groups["number"].Value, NumberStyles.None, CultureInfo.InvariantCulture, out number)
                && number >= 1
                && number <= MaxSavepointNumber;
        }

        private static string RequireBaseTurnId(string turnId)
        {
            var value = (turnId ?? string.Empty).Trim();
            if (!IsBaseTurnId(value))
            {
                throw new InvalidOperationException("Select a loaded turn before using a savepoint.");
            }

            return value;
        }

        private static AusterlitzDbContext Open()
        {
            var db = new AusterlitzDbContext();
            db.Database.CommandTimeout = 300;
            return db;
        }

        private static void EnsureTurnIdWidth(AusterlitzDbContext db)
        {
            db.Database.ExecuteSqlCommand(WidenTurnIdSql);
        }

        private static void RequireStoredTurn(AusterlitzDbContext db, string turnId)
        {
            var count = db.Database.SqlQuery<int>(
                "SELECT COUNT(*) FROM dbo.TS_00TurnDetails WHERE TurnId = @turnId",
                new SqlParameter("@turnId", turnId)).Single();
            if (count == 0)
            {
                throw new InvalidOperationException("Turn " + turnId + " is not stored.");
            }
        }

        private static List<TurnSavepointListItem> ReadSavepoints(AusterlitzDbContext db, string baseTurnId)
        {
            var rows = db.Database.SqlQuery<string>(
                "SELECT TurnId FROM dbo.TS_00TurnDetails WHERE TurnId LIKE @pattern",
                new SqlParameter("@pattern", baseTurnId + "[_]%")).ToList();

            var items = new List<TurnSavepointListItem>();
            foreach (var row in rows)
            {
                string parsedBase;
                int number;
                if (!TryParse(row, out parsedBase, out number))
                {
                    continue;
                }

                if (!string.Equals(parsedBase, baseTurnId, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                items.Add(new TurnSavepointListItem
                {
                    SavepointId = row,
                    Number = number
                });
            }

            items.Sort(delegate (TurnSavepointListItem left, TurnSavepointListItem right)
            {
                return right.Number.CompareTo(left.Number);
            });
            return items;
        }

        private static void CopyTurn(AusterlitzDbContext db, string sourceTurnId, string targetTurnId)
        {
            if (string.Equals(sourceTurnId, targetTurnId, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("A savepoint cannot be copied onto itself.");
            }

            RequireStoredTurn(db, sourceTurnId);
            var tables = GetTurnTables(db);
            using (var transaction = db.Database.BeginTransaction())
            {
                try
                {
                    foreach (var table in tables)
                    {
                        DeleteTableRows(db, table, targetTurnId);
                    }

                    foreach (var table in tables)
                    {
                        InsertTableCopy(db, table, sourceTurnId, targetTurnId);
                    }

                    transaction.Commit();
                }
                catch
                {
                    transaction.Rollback();
                    throw;
                }
            }
        }

        private static void DeleteTurnRows(AusterlitzDbContext db, string turnId)
        {
            var tables = GetTurnTables(db);
            using (var transaction = db.Database.BeginTransaction())
            {
                try
                {
                    foreach (var table in tables)
                    {
                        DeleteTableRows(db, table, turnId);
                    }

                    transaction.Commit();
                }
                catch
                {
                    transaction.Rollback();
                    throw;
                }
            }
        }

        private static List<string> GetTurnTables(AusterlitzDbContext db)
        {
            return db.Database.SqlQuery<string>(@"
SELECT t.name
FROM sys.tables AS t
INNER JOIN sys.columns AS c ON c.object_id = t.object_id AND c.name = N'TurnId'
WHERE SCHEMA_NAME(t.schema_id) = N'dbo'
ORDER BY t.name").ToList();
        }

        private static void DeleteTableRows(AusterlitzDbContext db, string tableName, string turnId)
        {
            var table = QuoteIdentifier(tableName);
            db.Database.ExecuteSqlCommand(
                "DELETE FROM dbo." + table + " WHERE TurnId = @turnId",
                new SqlParameter("@turnId", turnId));
        }

        private static void InsertTableCopy(AusterlitzDbContext db, string tableName, string sourceTurnId, string targetTurnId)
        {
            var columns = db.Database.SqlQuery<TurnColumnRow>(@"
SELECT c.name AS Name,
       CAST(c.is_identity AS bit) AS IsIdentity,
       TYPE_NAME(c.user_type_id) AS TypeName
FROM sys.columns AS c
INNER JOIN sys.tables AS t ON t.object_id = c.object_id
WHERE SCHEMA_NAME(t.schema_id) = N'dbo'
  AND t.name = @tableName
  AND c.is_computed = 0
ORDER BY c.column_id",
                new SqlParameter("@tableName", tableName)).ToList();

            var insertColumns = new List<string>();
            var selectColumns = new List<string>();
            foreach (var column in columns)
            {
                if (column == null || column.IsIdentity)
                {
                    continue;
                }

                if (string.Equals(column.TypeName, "timestamp", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(column.TypeName, "rowversion", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var quoted = QuoteIdentifier(column.Name);
                insertColumns.Add(quoted);
                if (string.Equals(column.Name, "TurnId", StringComparison.OrdinalIgnoreCase))
                {
                    selectColumns.Add("@targetTurnId");
                }
                else
                {
                    selectColumns.Add(quoted);
                }
            }

            if (insertColumns.Count == 0)
            {
                throw new InvalidOperationException("Table " + tableName + " has no columns that can be copied.");
            }

            var table = QuoteIdentifier(tableName);
            var sql = "INSERT INTO dbo." + table + " (" + string.Join(", ", insertColumns) + ") "
                + "SELECT " + string.Join(", ", selectColumns) + " "
                + "FROM dbo." + table + " WHERE TurnId = @sourceTurnId";

            db.Database.ExecuteSqlCommand(
                sql,
                new SqlParameter("@targetTurnId", targetTurnId),
                new SqlParameter("@sourceTurnId", sourceTurnId));
        }

        private static string QuoteIdentifier(string name)
        {
            if (string.IsNullOrWhiteSpace(name) || !Regex.IsMatch(name, @"^[A-Za-z_][A-Za-z0-9_]*$"))
            {
                throw new InvalidOperationException("Unexpected database name '" + name + "'.");
            }

            return "[" + name + "]";
        }

        public sealed class TurnColumnRow
        {
            public string Name { get; set; }
            public bool IsIdentity { get; set; }
            public string TypeName { get; set; }
        }
    }
}
