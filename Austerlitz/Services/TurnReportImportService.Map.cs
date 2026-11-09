using Austerlitz.DAL;
using Austerlitz.Models;
using System;
using System.Collections;
using System.Collections.Generic;
using System.Data.Entity;
using System.Data.SqlClient;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;

namespace Austerlitz.Services
{
    public partial class TurnReportImportService
    {
        private enum MapColumnPanel
        {
            None,
            OneToForty,
            FortyOneToEighty,
            FiftyOneToNinety
        }

        private enum MapSection
        {
            EuropeWest,
            EuropeEast,
            Caribbean,
            India,
            Done
        }

        // Column headings are digits and spaces. East is checked before India because the
        // east heading also contains "51 52 ... 60" further along the line.
        private const string HeaderOneToForty = "    1  2  3  4  5  6  7  8  9 10";
        private const string HeaderFortyOneToEighty = "   41 42 43 44 45 46 47 48 49 50";
        private const string HeaderFiftyOneToNinety = "   51 52 53 54 55 56 57 58 59 60";

        private int LoadTRMap(ArrayList lineList, int lineLocation, AusterlitzDbContext auDB, string turnId)
        {
            try
            {
                var locationFound = false;
                var xStart = 1;
                var section = MapSection.EuropeWest;
                var coordinatesOnALine = new TR_MapCoordinates[40];

                var existingCoordinates = auDB.TR_MapCoordinates.Where(z => z.TurnId == turnId);
                auDB.TR_MapCoordinates.RemoveRange(existingCoordinates);

                for (; lineLocation < lineList.Count; lineLocation++)
                {
                    var lineToProcess = lineList[lineLocation].ToString();
                    var header = IdentifyMapHeader(lineToProcess);
                    var sectionColumns = ColumnsForSection(section);

                    if (header != MapColumnPanel.None && header == sectionColumns)
                    {
                        if (!locationFound)
                        {
                            locationFound = true;
                            xStart = XStartForSection(section);
                            continue;
                        }

                        // The same heading is printed at the bottom of a page and again at the top
                        // of the next page. That is still this panel. A different following heading
                        // means this panel has finished.
                        if (NextHeaderContinuesPanel(lineList, lineLocation + 1, sectionColumns))
                        {
                            continue;
                        }

                        locationFound = false;
                        section = NextSection(section);
                        if (section == MapSection.Done)
                        {
                            break;
                        }

                        continue;
                    }

                    if (!locationFound)
                    {
                        continue;
                    }

                    int rowNumber;
                    if (!TryReadMapRowNumber(lineToProcess, out rowNumber))
                    {
                        continue;
                    }

                    if (lineToProcess.Length < 3 + 40 * 3)
                    {
                        throw new Exception("Map row " + rowNumber + " is shorter than 40 coordinates.");
                    }

                    for (var x = xStart; x < xStart + 40; x++)
                    {
                        var coordinate = lineToProcess.Substring(3 + (x - xStart) * 3, 3);
                        coordinatesOnALine[x - xStart] = new TR_MapCoordinates
                        {
                            X = x,
                            Y = rowNumber,
                            TurnId = turnId,
                            State = coordinate.Substring(0, 1),
                            Population = coordinate.Substring(1, 1),
                            ProductionSite = coordinate.Substring(2, 1)
                        };
                    }

                    auDB.TR_MapCoordinates.AddRange(coordinatesOnALine);
                    auDB.SaveChanges();
                }

                return lineLocation;
            }
            catch (Exception ex)
            {
                var detail = ex;
                while (detail.InnerException != null)
                {
                    detail = detail.InnerException;
                }

                throw new Exception("loadTRMap: " + detail.Message, ex);
            }
        }

        private static MapColumnPanel ColumnsForSection(MapSection section)
        {
            if (section == MapSection.EuropeWest || section == MapSection.Caribbean) return MapColumnPanel.OneToForty;
            if (section == MapSection.EuropeEast) return MapColumnPanel.FortyOneToEighty;
            if (section == MapSection.India) return MapColumnPanel.FiftyOneToNinety;
            return MapColumnPanel.None;
        }

        private static int XStartForSection(MapSection section)
        {
            if (section == MapSection.EuropeEast) return 41;
            if (section == MapSection.India) return 51;
            return 1;
        }

        private static MapSection NextSection(MapSection section)
        {
            if (section == MapSection.EuropeWest) return MapSection.EuropeEast;
            if (section == MapSection.EuropeEast) return MapSection.Caribbean;
            if (section == MapSection.Caribbean) return MapSection.India;
            return MapSection.Done;
        }

        private static MapColumnPanel IdentifyMapHeader(string line)
        {
            if (string.IsNullOrEmpty(line) || !IsSpacesAndDigits(line)) return MapColumnPanel.None;

            // Match the start of the heading. A simulated battle grid also contains
            // "1  2  3 ..." but it is indented further and continues past column 40.
            if (line.StartsWith(HeaderFortyOneToEighty, StringComparison.Ordinal)
                && line.IndexOf("79 80", StringComparison.Ordinal) >= 0)
            {
                return MapColumnPanel.FortyOneToEighty;
            }

            if (line.StartsWith(HeaderFiftyOneToNinety, StringComparison.Ordinal)
                && line.IndexOf("89 90", StringComparison.Ordinal) >= 0)
            {
                return MapColumnPanel.FiftyOneToNinety;
            }

            if (line.StartsWith(HeaderOneToForty, StringComparison.Ordinal)
                && line.IndexOf("39 40", StringComparison.Ordinal) >= 0
                && line.IndexOf("41", StringComparison.Ordinal) < 0)
            {
                return MapColumnPanel.OneToForty;
            }

            return MapColumnPanel.None;
        }

        private static bool IsSpacesAndDigits(string line)
        {
            for (var i = 0; i < line.Length; i++)
            {
                var c = line[i];
                if (c != ' ' && (c < '0' || c > '9')) return false;
            }

            return true;
        }

        private static bool NextHeaderContinuesPanel(ArrayList lineList, int start, MapColumnPanel panel)
        {
            for (var i = start; i < lineList.Count; i++)
            {
                var header = IdentifyMapHeader(lineList[i].ToString());
                if (header == MapColumnPanel.None) continue;
                return header == panel;
            }

            return false;
        }

        private static bool TryReadMapRowNumber(string line, out int rowNumber)
        {
            rowNumber = 0;
            if (string.IsNullOrEmpty(line) || line.Length < 2) return false;
            return int.TryParse(line.Substring(0, 2), out rowNumber) && rowNumber > 0;
        }
    }
}
