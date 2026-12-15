-- Savepoint ids are the turn id plus _1, _2, ... and need more than varchar(13).
-- nvarchar TurnId columns are already 16 characters, which holds a three-digit suffix.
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
DEALLOCATE turn_tables;
