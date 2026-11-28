// Basic opening book (well-known openings, ECO | name | moves). For the full Lichess database (3,500+ lines, CC0) use "Download full database" in the Opening trainer.
export const BASIC = `
A00|Polish Opening|b4
A00|Grob Opening|g4
A01|Nimzo-Larsen Attack|b3
A02|Bird Opening|f4
A04|Zukertort Opening|Nf3
A06|Zukertort Opening: Queen's Gambit Declined|Nf3 d5
A07|King's Indian Attack|Nf3 d5 g3
A10|English Opening|c4
A15|English Opening: Anglo-Indian Defense|c4 Nf6
A20|English Opening: King's English Variation|c4 e5
A30|English Opening: Symmetrical Variation|c4 c5
A40|Englund Gambit|d4 e5
A40|Queen's Pawn Game|d4
A45|Trompowsky Attack|d4 Nf6 Bg5
A46|Torre Attack|d4 Nf6 Nf3 e6 Bg5
A45|Indian Defense|d4 Nf6
A51|Budapest Gambit|d4 Nf6 c4 e5
A53|Old Indian Defense|d4 Nf6 c4 d6
A57|Benko Gambit|d4 Nf6 c4 c5 d5 b5
A60|Benoni Defense: Modern Variation|d4 Nf6 c4 c5 d5 e6
A80|Dutch Defense|d4 f5
A83|Dutch Defense: Staunton Gambit|d4 f5 e4 fxe4 Nc3 Nf6 Bg5
A87|Dutch Defense: Leningrad Variation|d4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6
B00|Nimzowitsch Defense|e4 Nc6
B01|Scandinavian Defense|e4 d5
B01|Scandinavian Defense: Main Line|e4 d5 exd5 Qxd5 Nc3 Qa5
B02|Alekhine Defense|e4 Nf6
B06|Modern Defense|e4 g6
B07|Pirc Defense|e4 d6 d4 Nf6 Nc3
B09|Pirc Defense: Austrian Attack|e4 d6 d4 Nf6 Nc3 g6 f4
B10|Caro-Kann Defense|e4 c6
B12|Caro-Kann Defense: Advance Variation|e4 c6 d4 d5 e5
B13|Caro-Kann Defense: Exchange Variation|e4 c6 d4 d5 exd5 cxd5
B14|Caro-Kann Defense: Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4
B18|Caro-Kann Defense: Classical Variation|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5
B20|Sicilian Defense|e4 c5
B21|Sicilian Defense: Smith-Morra Gambit|e4 c5 d4 cxd4 c3
B22|Sicilian Defense: Alapin Variation|e4 c5 c3
B23|Sicilian Defense: Closed|e4 c5 Nc3
B23|Sicilian Defense: Grand Prix Attack|e4 c5 Nc3 Nc6 f4
B27|Sicilian Defense: Hyperaccelerated Dragon|e4 c5 Nf3 g6
B30|Sicilian Defense: Old Sicilian|e4 c5 Nf3 Nc6
B33|Sicilian Defense: Sveshnikov Variation|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5
B35|Sicilian Defense: Accelerated Dragon|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6
B41|Sicilian Defense: Kan Variation|e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6
B44|Sicilian Defense: Taimanov Variation|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6
B51|Sicilian Defense: Moscow Variation|e4 c5 Nf3 d6 Bb5+
B56|Sicilian Defense: Classical Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3
B60|Sicilian Defense: Richter-Rauzer Attack|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5
B70|Sicilian Defense: Dragon Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
B80|Sicilian Defense: Scheveningen Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6
B90|Sicilian Defense: Najdorf Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
B97|Sicilian Defense: Najdorf Variation, Poisoned Pawn Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6
C00|French Defense|e4 e6
C01|French Defense: Exchange Variation|e4 e6 d4 d5 exd5 exd5
C02|French Defense: Advance Variation|e4 e6 d4 d5 e5
C03|French Defense: Tarrasch Variation|e4 e6 d4 d5 Nd2
C10|French Defense: Rubinstein Variation|e4 e6 d4 d5 Nc3 dxe4 Nxe4
C11|French Defense: Classical Variation|e4 e6 d4 d5 Nc3 Nf6
C15|French Defense: Winawer Variation|e4 e6 d4 d5 Nc3 Bb4
C20|King's Pawn Game|e4 e5
C21|Danish Gambit|e4 e5 d4 exd4 c3
C22|Center Game|e4 e5 d4 exd4 Qxd4
C23|Bishop's Opening|e4 e5 Bc4
C25|Vienna Game|e4 e5 Nc3
C26|Vienna Game: Falkbeer Variation|e4 e5 Nc3 Nf6
C30|King's Gambit|e4 e5 f4
C33|King's Gambit Accepted|e4 e5 f4 exf4
C40|King's Knight Opening|e4 e5 Nf3
C40|Latvian Gambit|e4 e5 Nf3 f5
C41|Philidor Defense|e4 e5 Nf3 d6
C42|Russian Game|e4 e5 Nf3 Nf6
C44|Scotch Game|e4 e5 Nf3 Nc6 d4
C44|Ponziani Opening|e4 e5 Nf3 Nc6 c3
C45|Scotch Game: Classical Variation|e4 e5 Nf3 Nc6 d4 exd4 Nxd4
C47|Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6
C50|Italian Game|e4 e5 Nf3 Nc6 Bc4
C51|Italian Game: Evans Gambit|e4 e5 Nf3 Nc6 Bc4 Bc5 b4
C53|Italian Game: Classical Variation|e4 e5 Nf3 Nc6 Bc4 Bc5 c3
C54|Italian Game: Giuoco Pianissimo|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3
C55|Italian Game: Two Knights Defense|e4 e5 Nf3 Nc6 Bc4 Nf6
C57|Italian Game: Two Knights Defense, Fried Liver Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7
C60|Ruy Lopez|e4 e5 Nf3 Nc6 Bb5
C65|Ruy Lopez: Berlin Defense|e4 e5 Nf3 Nc6 Bb5 Nf6
C68|Ruy Lopez: Exchange Variation|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6
C70|Ruy Lopez: Morphy Defense|e4 e5 Nf3 Nc6 Bb5 a6 Ba4
C84|Ruy Lopez: Closed Variation|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7
C89|Ruy Lopez: Marshall Attack|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5
D00|Queen's Pawn Game|d4 d5
D00|Queen's Pawn Game: Stonewall Attack|d4 d5 e3 Nf6 Bd3
D02|Queen's Pawn Game: London System|d4 d5 Nf3 Nf6 Bf4
D04|Queen's Pawn Game: Colle System|d4 d5 Nf3 Nf6 e3
D06|Queen's Gambit|d4 d5 c4
D07|Queen's Gambit Declined: Chigorin Defense|d4 d5 c4 Nc6
D10|Slav Defense|d4 d5 c4 c6
D20|Queen's Gambit Accepted|d4 d5 c4 dxc4
D30|Queen's Gambit Declined|d4 d5 c4 e6
D35|Queen's Gambit Declined: Exchange Variation|d4 d5 c4 e6 Nc3 Nf6 cxd5
D43|Semi-Slav Defense|d4 d5 c4 e6 Nc3 Nf6 Nf3 c6
D80|Grünfeld Defense|d4 Nf6 c4 g6 Nc3 d5
D85|Grünfeld Defense: Exchange Variation|d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5
E00|Catalan Opening|d4 Nf6 c4 e6 g3
E11|Bogo-Indian Defense|d4 Nf6 c4 e6 Nf3 Bb4+
E12|Queen's Indian Defense|d4 Nf6 c4 e6 Nf3 b6
E20|Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4
E32|Nimzo-Indian Defense: Classical Variation|d4 Nf6 c4 e6 Nc3 Bb4 Qc2
E60|King's Indian Defense|d4 Nf6 c4 g6
E70|King's Indian Defense: Normal Variation|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6
E80|King's Indian Defense: Sämisch Variation|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3
E91|King's Indian Defense: Classical Variation|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2
`;
