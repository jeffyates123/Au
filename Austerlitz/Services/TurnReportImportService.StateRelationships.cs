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
        private int LoadStateRelationships(ArrayList lineList, int lineLocation, AusterlitzDbContext auDB, string turnId)
        {
            try
            {
                var originalLineLocation = lineLocation;
                var existingRecords = auDB.TR_StateRelationships.Where(x => x.TurnId == turnId);
                auDB.TR_StateRelationships.RemoveRange(existingRecords);
                auDB.SaveChanges();

                var parsedRelationshipLines = new List<ParsedRelationshipLine>();
                var relationshipLineFound = false;

                for (; lineLocation < lineList.Count; lineLocation++)
                {
                    var lineToProcess = lineList[lineLocation].ToString();
                    var parsedLine = ParseRelationshipLine(lineToProcess);
                    if (parsedLine != null)
                    {
                        relationshipLineFound = true;
                        parsedRelationshipLines.Add(parsedLine);
                        continue;
                    }

                    if (relationshipLineFound)
                    {
                        break;
                    }

                    if (!string.IsNullOrWhiteSpace(lineToProcess))
                    {
                        break;
                    }
                }

                var relationshipBySourceAndTarget = new Dictionary<string, ParsedRelationshipPair>(StringComparer.OrdinalIgnoreCase);
                foreach (var relationshipLine in parsedRelationshipLines)
                {
                    var targetRelationships = ParseRelationshipPairs(relationshipLine.PairsText);
                    foreach (var targetRelationship in targetRelationships)
                    {
                        var key = relationshipLine.SourceState + "|" + targetRelationship.Key;
                        relationshipBySourceAndTarget[key] = new ParsedRelationshipPair
                        {
                            SourceState = relationshipLine.SourceState,
                            TargetState = targetRelationship.Key,
                            Relationship = targetRelationship.Value
                        };
                    }
                }

                AddOwnTurnRelationships(lineList, turnId, relationshipBySourceAndTarget);
                if (relationshipBySourceAndTarget.Count == 0)
                {
                    return originalLineLocation;
                }

                foreach (var relationship in relationshipBySourceAndTarget.Values)
                {
                    auDB.TR_StateRelationships.Add(new TR_StateRelationships
                    {
                        TurnId = turnId,
                        SourceState = relationship.SourceState,
                        State = relationship.TargetState,
                        Relationship = relationship.Relationship
                    });
                }

                auDB.SaveChanges();
                return lineLocation;
            }
            catch (Exception ex)
            {
                throw new Exception("loadStateRelationships: " + ex.Message, ex);
            }
        }

        private static void AddOwnTurnRelationships(ArrayList lineList, string turnId, Dictionary<string, ParsedRelationshipPair> relationshipBySourceAndTarget)
        {
            if (lineList == null || string.IsNullOrWhiteSpace(turnId) || turnId.Length < 4)
            {
                return;
            }

            var ownState = turnId.Substring(3, 1).ToUpperInvariant();
            if (ownState.Length != 1 || ownState[0] < 'A' || ownState[0] > 'Z')
            {
                return;
            }

            var headerPattern = new Regex(
                @"War to:\s*(?<war>.*?)\s+Neutral to:\s*(?<neutral>.*?)\s+Trade to:\s*(?<trade>.*?)\s+Alliance to:\s*(?<alliance>.*)$",
                RegexOptions.IgnoreCase);
            foreach (var line in lineList)
            {
                var lineText = (line ?? string.Empty).ToString();
                var headerMatch = headerPattern.Match(lineText);
                if (!headerMatch.Success)
                {
                    continue;
                }

                AddOwnRelationshipGroup(relationshipBySourceAndTarget, ownState, headerMatch.Groups["war"].Value, 1);
                AddOwnRelationshipGroup(relationshipBySourceAndTarget, ownState, headerMatch.Groups["neutral"].Value, 2);
                AddOwnRelationshipGroup(relationshipBySourceAndTarget, ownState, headerMatch.Groups["trade"].Value, 3);
                AddOwnRelationshipGroup(relationshipBySourceAndTarget, ownState, headerMatch.Groups["alliance"].Value, 4);
                return;
            }
        }

        private static void AddOwnRelationshipGroup(Dictionary<string, ParsedRelationshipPair> relationshipBySourceAndTarget, string ownState, string statesText, int relationship)
        {
            var stateMatches = Regex.Matches(statesText ?? string.Empty, @"[A-Za-z]");
            foreach (Match stateMatch in stateMatches)
            {
                var targetState = (stateMatch.Value ?? string.Empty).Trim().ToUpperInvariant();
                if (string.IsNullOrWhiteSpace(targetState) || targetState == ownState)
                {
                    continue;
                }

                relationshipBySourceAndTarget[ownState + "|" + targetState] = new ParsedRelationshipPair
                {
                    SourceState = ownState,
                    TargetState = targetState,
                    Relationship = relationship
                };
            }
        }

        private static ParsedRelationshipLine ParseRelationshipLine(string lineToProcess)
        {
            if (string.IsNullOrWhiteSpace(lineToProcess))
            {
                return null;
            }

            var lineMatch = Regex.Match(
                lineToProcess,
                @"^Relationship of\s+(?<source>[A-Za-z])\s+to other countries:\s*(?<pairs>.+)$",
                RegexOptions.IgnoreCase);
            if (!lineMatch.Success)
            {
                return null;
            }

            return new ParsedRelationshipLine
            {
                SourceState = (lineMatch.Groups["source"].Value ?? string.Empty).Trim().ToUpperInvariant(),
                PairsText = lineMatch.Groups["pairs"].Value ?? string.Empty
            };
        }

        private static Dictionary<string, int> ParseRelationshipPairs(string pairsText)
        {
            var results = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            if (string.IsNullOrWhiteSpace(pairsText))
            {
                return results;
            }

            var pairMatches = Regex.Matches(pairsText, @"(?<state>[A-Za-z])\s*-\s*(?<value>\d+)");
            foreach (Match pairMatch in pairMatches)
            {
                if (!pairMatch.Success)
                {
                    continue;
                }

                var targetState = (pairMatch.Groups["state"].Value ?? string.Empty).Trim().ToUpperInvariant();
                if (string.IsNullOrWhiteSpace(targetState))
                {
                    continue;
                }

                int relationshipValue;
                if (!int.TryParse(pairMatch.Groups["value"].Value, out relationshipValue))
                {
                    continue;
                }

                results[targetState] = relationshipValue;
            }

            return results;
        }

        private class ParsedRelationshipLine
        {
            public string SourceState { get; set; }
            public string PairsText { get; set; }
        }

        private class ParsedRelationshipPair
        {
            public string SourceState { get; set; }
            public string TargetState { get; set; }
            public int Relationship { get; set; }
        }
    }
}
