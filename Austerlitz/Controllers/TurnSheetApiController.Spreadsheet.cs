using Austerlitz.DAL;
using Austerlitz.Services;
using System.Collections;
using System.Collections.Generic;
using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Globalization;
using System.Text.RegularExpressions;
using System.Text;
using System.Threading.Tasks;
using System.Web;
using System.Web.Http;
using System.Web.Hosting;

namespace Austerlitz.Controllers
{
    public partial class TurnSheetApiController : ApiController
    {
        private static readonly IDictionary<string, Action<Austerlitz.Domain.TurnSheetManager, object[]>> ImportSectionHandlers =
            new Dictionary<string, Action<Austerlitz.Domain.TurnSheetManager, object[]>>(StringComparer.OrdinalIgnoreCase)
            {
                { "TS_01", (m, r) => m.PostTSTransferGoods(ToRows<TS_01TransferGoods>(r)) },
                { "TS_02", (m, r) => m.PostTSDemolishItems(ToRows<TS_02DemolishItems>(r)) },
                { "TS_03", (m, r) => m.PostTSSetUpBrigades(ToRows<TS_03SetUpBrigades>(r)) },
                { "TS_04", (m, r) => m.PostTSSetUpAdditionalBrigades(ToRows<TS_04SetUpAdditionalBrigades>(r)) },
                { "TS_05", (m, r) => m.PostTSIncreaseHeadcount(ToRows<TS_05IncreaseHeadcount>(r)) },
                { "TS_06", (m, r) => m.PostTSIncreaseBrigadeXP(ToRows<TS_06IncreaseBrigadeXP>(r)) },
                { "TS_07", (m, r) => m.PostTSExchangeBattalions(ToRows<TS_07ExchangeBattalions>(r)) },
                { "TS_08", (m, r) => m.PostTSMergeBattalions(ToRows<TS_08MergeBattalions>(r)) },
                { "TS_09", (m, r) => m.PostTSRepairShips_BaggageTrains(ToRows<TS_09RepairShips_BaggageTrains>(r)) },
                { "TS_10", (m, r) => m.PostTSBuildShips(ToRows<TS_10BuildShips>(r)) },
                { "TS_11", (m, r) => m.PostTSBuildBaggageTrain(ToRows<TS_11BuildBaggageTrain>(r)) },
                { "TS_12", (m, r) => m.PostTSIncreasePopulationDensity(ToRows<TS_12IncreasePopulationDensity>(r)) },
                { "TS_13", (m, r) => m.PostTSBuildProductionSites(ToRows<TS_13BuildProductionSites>(r)) },
                { "TS_14", (m, r) => m.PostTSFormFederations(ToRows<TS_14FormFederations>(r)) },
                { "TS_15", (m, r) => m.PostTSCoastalDefence(ToRows<TS_15CoastalDefence>(r)) },
                { "TS_16", (m, r) => m.PostTSSeaBlockade(ToRows<TS_16SeaBlockade>(r)) },
                { "TS_17", (m, r) => m.PostTSTradeAndLoading1(ToRows<TS_17TradeAndLoading1>(r)) },
                { "TS_18", (m, r) => m.PostTSMovement(ToRows<TS_18Movement>(r)) },
                { "TS_19", (m, r) => m.PostTSTradeAndLoading2(ToRows<TS_19TradeAndLoading2>(r)) },
                { "TS_20", (m, r) => m.PostTSBoarding(ToRows<TS_20Boarding>(r)) },
                { "TS_21", (m, r) => m.PostTSHandOverTerritory(ToRows<TS_21HandOverTerritory>(r)) },
                { "TS_22", (m, r) => m.PostTSChangeNames(ToRows<TS_22ChangeNames>(r)) },
                { "TS_23", (m, r) => m.PostTSChangeStateRelationships(ToRows<TS_23ChangeStateRelationships>(r)) }
            };

        [HttpPost]
        public System.Web.Http.IHttpActionResult PostSaveTurnsheetSpreadsheet(string turnId)
        {
            return SaveTurnsheetSpreadsheet(turnId);
        }

        [HttpPost]
        public async Task<IHttpActionResult> PostImportTurnsheetSpreadsheet(string turnId)
        {
            if (string.IsNullOrWhiteSpace(turnId))
            {
                return BadRequest("TurnId is required.");
            }

            if (!Request.Content.IsMimeMultipartContent())
            {
                return ResponseMessage(Request.CreateResponse(HttpStatusCode.UnsupportedMediaType, "Expected multipart/form-data."));
            }

            try
            {
                var provider = new MultipartMemoryStreamProvider();
                await Request.Content.ReadAsMultipartAsync(provider);

                Stream workbookStream = null;
                string uploadedFileName = null;
                foreach (var part in provider.Contents)
                {
                    var disposition = part.Headers.ContentDisposition;
                    if (disposition == null || string.IsNullOrWhiteSpace(disposition.FileName))
                    {
                        continue;
                    }

                    uploadedFileName = disposition.FileName;
                    var bytes = await part.ReadAsByteArrayAsync();
                    workbookStream = new MemoryStream(bytes);
                    break;
                }

                if (workbookStream == null)
                {
                    return BadRequest("No spreadsheet file found in upload.");
                }

                string savepointId;
                if (Austerlitz.Domain.TurnSavepointService.TrySavepointIdFromFileName(uploadedFileName, out savepointId))
                {
                    workbookStream.Dispose();
                    try
                    {
                        var restoredId = new Austerlitz.Domain.TurnSavepointService().Restore(turnId, savepointId);
                        return Ok(new
                        {
                            turnId = turnId,
                            restoredSavepoint = restoredId,
                            succeededSections = new string[0],
                            failedSections = new object[0],
                            message = "Restored savepoint " + restoredId + "."
                        });
                    }
                    catch (InvalidOperationException ex)
                    {
                        return Content(HttpStatusCode.BadRequest, ex.Message);
                    }
                }

                var turnSheetManager = new Austerlitz.Domain.TurnSheetManager();
                var turnsheetExcelService = new TurnsheetExcelService();
                var deletedRows = turnSheetManager.ClearTurnOrders(turnId);

                TurnsheetExcelService.ImportResult importResult;
                using (workbookStream)
                {
                    importResult = turnsheetExcelService.LoadTurnsheet(turnId, workbookStream);
                }

                var succeededSections = new List<string>();
                var failedSections = new List<object>();
                var importedRowCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

                foreach (var section in importResult.Sections)
                {
                    if (section == null || string.IsNullOrWhiteSpace(section.SectionKey))
                    {
                        continue;
                    }

                    importedRowCounts[section.SectionKey] = section.ImportedRowCount;

                    if (!string.IsNullOrWhiteSpace(section.Error))
                    {
                        failedSections.Add(new
                        {
                            section = section.SectionKey,
                            message = section.Error
                        });
                        continue;
                    }

                    try
                    {
                        SaveImportedSection(turnSheetManager, section.SectionKey, section.Rows);
                        succeededSections.Add(section.SectionKey);
                    }
                    catch (Exception ex)
                    {
                        failedSections.Add(new
                        {
                            section = section.SectionKey,
                            message = ex.Message
                        });
                    }
                }

                var summary = "Imported " + succeededSections.Count + " sections";
                if (failedSections.Count > 0)
                {
                    summary += "; " + failedSections.Count + " sections failed.";
                }
                else
                {
                    summary += " successfully.";
                }

                return Ok(new
                {
                    turnId = turnId,
                    deletedRows = deletedRows,
                    succeededSections = succeededSections,
                    failedSections = failedSections,
                    importedRowCounts = importedRowCounts,
                    message = summary
                });
            }
            catch (Exception ex)
            {
                return Content(HttpStatusCode.InternalServerError, BuildExceptionDetail(ex));
            }
        }

        [HttpPost]
        public System.Web.Http.IHttpActionResult SaveTurnsheetSpreadsheet(string turnId)
        {
            if (string.IsNullOrWhiteSpace(turnId))
            {
                return Ok(false);
            }

            string savepointId = null;
            try
            {
                var turnSheetManager = new Austerlitz.Domain.TurnSheetManager();
                var turnsheetExcelService = new Austerlitz.Services.TurnsheetExcelService();
                var savepoints = new Austerlitz.Domain.TurnSavepointService();
                TS_00TurnDetails turnDetails;
                using (var dataContext = new AusterlitzDbContext())
                {
                    turnDetails = dataContext.TS_00TurnDetails.FirstOrDefault(x => x.TurnId == turnId);
                    PopulateMissingTurnHeaderFromTurnsFolder(turnId, turnDetails);
                    dataContext.SaveChanges();
                }

                savepointId = savepoints.Create(turnId);
                turnsheetExcelService.SaveTurnsheet(savepointId, new[]
                {
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_01", turnSheetManager.GetTSTransferGoods(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_02", turnSheetManager.GetTSDemolishItems(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_03", turnSheetManager.GetTSSetUpBrigades(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_04", turnSheetManager.GetTSSetUpAdditionalBrigades(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_05", turnSheetManager.GetTSIncreaseHeadcount(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_06", turnSheetManager.GetTSIncreaseBrigadeXP(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_07", turnSheetManager.GetTSExchangeBattalions(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_08", turnSheetManager.GetTSMergeBattalions(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_09", turnSheetManager.GetTSRepairShips_BaggageTrains(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_10", turnSheetManager.GetTSBuildShips(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_11", turnSheetManager.GetTSBuildBaggageTrain(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_12", turnSheetManager.GetTSIncreasePopulationDensity(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_13", turnSheetManager.GetTSBuildProductionSites(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_14", turnSheetManager.GetTSFormFederations(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_15", turnSheetManager.GetTSCoastalDefence(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_16", turnSheetManager.GetTSSeaBlockade(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_17", turnSheetManager.GetTSTradeAndLoading1(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_18", turnSheetManager.GetTSMovement(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_19", turnSheetManager.GetTSTradeAndLoading2(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_20", turnSheetManager.GetTSBoarding(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_21", turnSheetManager.GetTSHandOverTerritory(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_22", turnSheetManager.GetTSChangeNames(turnId)),
                    new Austerlitz.Services.TurnsheetExcelService.SectionRows("TS_23", turnSheetManager.GetTSChangeStateRelationships(turnId))
                }, turnDetails);

                return Ok(new
                {
                    savepointId = savepointId,
                    fileName = savepointId + ".xlsx"
                });
            }
            catch (Exception ex)
            {
                var cleanupNote = DeleteSavepointAfterFailedSave(savepointId);
                if (ex is InvalidOperationException)
                {
                    return Content(HttpStatusCode.BadRequest, ex.Message + cleanupNote);
                }

                return Content(HttpStatusCode.InternalServerError, BuildExceptionDetail(ex) + cleanupNote);
            }
        }

        private static string DeleteSavepointAfterFailedSave(string savepointId)
        {
            if (string.IsNullOrWhiteSpace(savepointId))
            {
                return string.Empty;
            }

            var note = string.Empty;
            try
            {
                new TurnsheetExcelService().DeleteTurnsheetFile(savepointId);
            }
            catch (Exception cleanupEx)
            {
                note += Environment.NewLine + "Spreadsheet " + savepointId + ".xlsx was left in place. " + cleanupEx.Message;
            }

            try
            {
                new Austerlitz.Domain.TurnSavepointService().DeleteSavepoint(savepointId);
            }
            catch (Exception cleanupEx)
            {
                note += Environment.NewLine + "Savepoint " + savepointId + " was left in place. " + cleanupEx.Message;
            }

            return note;
        }

        [HttpGet]
        public IHttpActionResult GetTurnSavepoints(string turnId)
        {
            if (string.IsNullOrWhiteSpace(turnId))
            {
                return Content(HttpStatusCode.BadRequest, "TurnId is required.");
            }

            try
            {
                var savepoints = new Austerlitz.Domain.TurnSavepointService().List(turnId);
                return Ok(new { turnId = turnId, savepoints = savepoints });
            }
            catch (InvalidOperationException ex)
            {
                return Content(HttpStatusCode.BadRequest, ex.Message);
            }
            catch (Exception ex)
            {
                return Content(HttpStatusCode.InternalServerError, BuildExceptionDetail(ex));
            }
        }

        [HttpPost]
        public IHttpActionResult PostRestoreTurnSavepoint(string turnId, string savepointId)
        {
            if (string.IsNullOrWhiteSpace(turnId) || string.IsNullOrWhiteSpace(savepointId))
            {
                return Content(HttpStatusCode.BadRequest, "TurnId and savepointId are required.");
            }

            try
            {
                var restoredId = new Austerlitz.Domain.TurnSavepointService().Restore(turnId, savepointId);
                return Ok(new
                {
                    turnId = turnId,
                    restoredSavepoint = restoredId,
                    message = "Restored savepoint " + restoredId + "."
                });
            }
            catch (InvalidOperationException ex)
            {
                return Content(HttpStatusCode.BadRequest, ex.Message);
            }
            catch (Exception ex)
            {
                return Content(HttpStatusCode.InternalServerError, BuildExceptionDetail(ex));
            }
        }

        private static void SaveImportedSection(Austerlitz.Domain.TurnSheetManager turnSheetManager, string sectionKey, object[] rows)
        {
            Action<Austerlitz.Domain.TurnSheetManager, object[]> handler;
            if (!ImportSectionHandlers.TryGetValue(sectionKey ?? string.Empty, out handler))
            {
                throw new InvalidOperationException("Unknown section key: " + sectionKey + ".");
            }

            handler(turnSheetManager, rows);
        }

        private static T[] ToRows<T>(object[] rows) where T : class
        {
            return (rows ?? new object[0]).OfType<T>().ToArray();
        }

        private static string BuildExceptionDetail(Exception ex)
        {
            var sb = new StringBuilder();
            for (var e = ex; e != null; e = e.InnerException)
            {
                sb.AppendLine(e.GetType().FullName + ": " + e.Message);
                sb.AppendLine(e.StackTrace);
                sb.AppendLine("---");
            }

            return sb.ToString();
        }

        private static void PopulateMissingTurnHeaderFromTurnsFolder(string turnId, TS_00TurnDetails turnDetails)
        {
            if (turnDetails == null || string.IsNullOrWhiteSpace(turnId) || turnId.Length < 8)
            {
                return;
            }

            var needsAccount = string.IsNullOrWhiteSpace(turnDetails.AccountNo);
            var needsPlayer = string.IsNullOrWhiteSpace(turnDetails.PlayerName);
            var needsProcessDate = !turnDetails.ProcessDate.HasValue;
            if (!needsAccount && !needsPlayer && !needsProcessDate)
            {
                return;
            }

            TurnHeaderSnapshot snapshot;
            if (!TryFindTurnHeaderSnapshot(turnId, out snapshot))
            {
                return;
            }

            if (needsAccount && !string.IsNullOrWhiteSpace(snapshot.AccountNo))
            {
                turnDetails.AccountNo = snapshot.AccountNo;
            }

            if (needsPlayer && !string.IsNullOrWhiteSpace(snapshot.PlayerName))
            {
                turnDetails.PlayerName = Truncate(snapshot.PlayerName, 50);
            }

            if (needsProcessDate && snapshot.ProcessDate.HasValue)
            {
                turnDetails.ProcessDate = snapshot.ProcessDate.Value;
            }
        }

        private static bool TryFindTurnHeaderSnapshot(string turnId, out TurnHeaderSnapshot snapshot)
        {
            snapshot = null;

            var turnsDirectory = HostingEnvironment.MapPath("~/Turns");
            if (string.IsNullOrWhiteSpace(turnsDirectory) || !Directory.Exists(turnsDirectory))
            {
                return false;
            }

            var gameNo = turnId.Substring(0, 3);
            var stateLetter = turnId.Substring(3, 1).ToUpperInvariant();
            var monthToken = turnId.Substring(4, turnId.Length - 8);

            int turnYear;
            if (!int.TryParse(turnId.Substring(turnId.Length - 4), out turnYear))
            {
                return false;
            }

            var targetMonth = ParseMonthNumber(monthToken);
            if (!targetMonth.HasValue)
            {
                return false;
            }

            var files = Directory.GetFiles(turnsDirectory, "*.txt", SearchOption.TopDirectoryOnly);
            foreach (var file in files)
            {
                TurnHeaderSnapshot candidate;
                if (!TryParseTurnHeaderSnapshot(file, out candidate))
                {
                    continue;
                }

                if (!string.Equals(candidate.GameNo, gameNo, StringComparison.Ordinal))
                {
                    continue;
                }

                if (!string.Equals(candidate.State, stateLetter, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                if (!candidate.MonthNo.HasValue || candidate.MonthNo.Value != targetMonth.Value || candidate.Year != turnYear)
                {
                    continue;
                }

                snapshot = candidate;
                return true;
            }

            return false;
        }

        private static bool TryParseTurnHeaderSnapshot(string filePath, out TurnHeaderSnapshot snapshot)
        {
            snapshot = null;
            if (!File.Exists(filePath))
            {
                return false;
            }

            var gameRegex = new Regex(@"Game:\s*AU-\s*(?<gameNo>\d{1,3})\b(?<stateName>.*)$", RegexOptions.IgnoreCase);
            var compactRegex = new Regex(@"\bAU\s*(?<gameNo>\d{1,3})\s*(?<state>[A-Z])\b", RegexOptions.IgnoreCase);
            var monthRegex = new Regex(@"Month:\s*(?<month>[A-Za-z]{3,})\s+(?<year>\d{4})", RegexOptions.IgnoreCase);
            var accountRegex = new Regex(@"ACCOUNT:\s*(?<account>\d+)", RegexOptions.IgnoreCase);
            var playerRegex = new Regex(@"^\s*(?:Mr|Mrs|Miss|Ms|Dr)\.?\s+(?<name>.+?)\.?\s*$", RegexOptions.IgnoreCase);
            var processDateRegex = new Regex(@"Next turn due:\s*[A-Za-z]+\s+(?<day>\d{1,2})(?:ST|ND|RD|TH)\s+(?<month>[A-Za-z]+)", RegexOptions.IgnoreCase);

            string gameNo = null;
            string state = null;
            int? monthNo = null;
            int? year = null;
            string accountNo = null;
            string playerName = null;
            DateTime? processDate = null;

            foreach (var line in File.ReadLines(filePath).Take(60))
            {
                if (string.IsNullOrWhiteSpace(gameNo))
                {
                    var gameMatch = gameRegex.Match(line);
                    if (gameMatch.Success)
                    {
                        gameNo = TurnReportImportParsingUtils.NormalizeGameNo(gameMatch.Groups["gameNo"].Value);
                        string mappedState;
                        if (TurnReportImportParsingUtils.TryGetStateLetter(gameMatch.Groups["stateName"].Value.Trim(), out mappedState))
                        {
                            state = mappedState;
                        }
                    }
                }

                if (string.IsNullOrWhiteSpace(state))
                {
                    var compactMatch = compactRegex.Match(line);
                    if (compactMatch.Success)
                    {
                        if (string.IsNullOrWhiteSpace(gameNo))
                        {
                            gameNo = TurnReportImportParsingUtils.NormalizeGameNo(compactMatch.Groups["gameNo"].Value);
                        }
                        state = compactMatch.Groups["state"].Value.ToUpperInvariant();
                    }
                }

                if (!monthNo.HasValue || !year.HasValue)
                {
                    var monthMatch = monthRegex.Match(line);
                    if (monthMatch.Success)
                    {
                        monthNo = ParseMonthNumber(monthMatch.Groups["month"].Value);
                        int parsedYear;
                        if (int.TryParse(monthMatch.Groups["year"].Value, out parsedYear))
                        {
                            year = parsedYear;
                        }
                    }
                }

                if (string.IsNullOrWhiteSpace(accountNo))
                {
                    var accountMatch = accountRegex.Match(line);
                    if (accountMatch.Success)
                    {
                        accountNo = accountMatch.Groups["account"].Value;
                    }
                }

                if (string.IsNullOrWhiteSpace(playerName))
                {
                    var playerMatch = playerRegex.Match(line);
                    if (playerMatch.Success)
                    {
                        playerName = CleanPlayerName(playerMatch.Groups["name"].Value);
                    }
                }

                if (!processDate.HasValue)
                {
                    var processDateMatch = processDateRegex.Match(line);
                    if (processDateMatch.Success)
                    {
                        processDate = ParseProcessDate(processDateMatch.Groups["day"].Value, processDateMatch.Groups["month"].Value);
                    }
                }
            }

            if (string.IsNullOrWhiteSpace(gameNo) || string.IsNullOrWhiteSpace(state) || !monthNo.HasValue || !year.HasValue)
            {
                return false;
            }

            snapshot = new TurnHeaderSnapshot
            {
                GameNo = gameNo,
                State = state,
                MonthNo = monthNo,
                Year = year.Value,
                AccountNo = accountNo,
                PlayerName = playerName,
                ProcessDate = processDate
            };
            return true;
        }

        private static int? ParseMonthNumber(string monthToken)
        {
            if (string.IsNullOrWhiteSpace(monthToken))
            {
                return null;
            }

            DateTime parsedMonth;
            if (DateTime.TryParseExact(monthToken.Trim(), new[] { "MMM", "MMMM" }, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out parsedMonth))
            {
                return parsedMonth.Month;
            }

            return null;
        }

        private static DateTime? ParseProcessDate(string dayValue, string monthValue)
        {
            int day;
            if (!int.TryParse(dayValue, out day))
            {
                return null;
            }

            var monthNo = ParseMonthNumber(monthValue);
            if (!monthNo.HasValue)
            {
                return null;
            }

            try
            {
                return new DateTime(2000, monthNo.Value, day);
            }
            catch
            {
                return null;
            }
        }

        private static string Truncate(string value, int maxLength)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return value;
            }

            return value.Length <= maxLength ? value : value.Substring(0, maxLength);
        }

        private static string CleanPlayerName(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return value;
            }

            var cleaned = value.Trim();
            var warningIndex = cleaned.IndexOf("SEND SOME CREDIT BEFORE", StringComparison.OrdinalIgnoreCase);
            if (warningIndex >= 0)
            {
                cleaned = cleaned.Substring(0, warningIndex).Trim();
            }

            if (cleaned.EndsWith(".", StringComparison.Ordinal))
            {
                cleaned = cleaned.Substring(0, cleaned.Length - 1).TrimEnd();
            }

            return cleaned;
        }

        private sealed class TurnHeaderSnapshot
        {
            public string GameNo { get; set; }
            public string State { get; set; }
            public int? MonthNo { get; set; }
            public int Year { get; set; }
            public string AccountNo { get; set; }
            public string PlayerName { get; set; }
            public DateTime? ProcessDate { get; set; }
        }

        [HttpPost]
        public System.Web.Http.IHttpActionResult PostClearTurnOrders(string turnId)
        {
            if (string.IsNullOrWhiteSpace(turnId))
            {
                return BadRequest("TurnId is required.");
            }

            try
            {
                var turnSheetManager = new Austerlitz.Domain.TurnSheetManager();
                var deletedRows = turnSheetManager.ClearTurnOrders(turnId);
                return Ok(new { deletedRows = deletedRows });
            }
            catch (System.Exception ex)
            {
                return Content(System.Net.HttpStatusCode.InternalServerError, BuildExceptionDetail(ex));
            }
        }
    }
}
