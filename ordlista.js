// WineVault ordlista för etikettläsningen: druvor, ursprungsbeteckningar, områden och vanliga etikettord.
// Ett ord som läses nästan rätt rättas till ordet här. Flera ord på samma rad delas upp i enskilda ord.
window.WV_WORDS = `
Agiorgitiko Aglianico Airén Albana Albariño Alicante Bouschet Aligoté Alvarinho Ansonica Aragonez Arinto Arneis Assyrtiko Auxerrois
Baga Barbera Bical Blauburgunder Blaufränkisch Blauer Portugieser Bobal Bombino Bonarda Bourboulenc Brachetto Cabernet Sauvignon Franc
Cannonau Carignan Cariñena Carmenère Carricante Catarratto Cesanese Chardonnay Chasselas Chenin Blanc Ciliegiolo Cinsault Clairette
Colombard Cortese Corvina Corvinone Croatina Dolcetto Dornfelder Durif Encruzado Falanghina Fernão Pires Fiano Frappato Freisa Friulano
Furmint Gamay Garganega Garnacha Garnatxa Gewürztraminer Glera Godello Graciano Grauburgunder Grechetto Greco Grenache Grillo Grignolino
Gros Manseng Petit Manseng Grüner Veltliner Hárslevelű Inzolia Jacquère Juhfark Kerner Lagrein Lambrusco Lemberger Loureiro Macabeo
Malbec Malvasia Malvazija Mencía Merlot Mondeuse Monastrell Montepulciano Moscatel Moscato Mourvèdre Müller Thurgau Muscadelle Muscadet
Muscat Nebbiolo Negroamaro Nerello Mascalese Cappuccio Nero d'Avola Neuburger Nielluccio Pais País Palomino Pecorino Pedro Ximénez
Petite Sirah Petit Verdot Picpoul Pinot Noir Blanc Gris Grigio Meunier Pinotage Plavac Mali Primitivo Prieto Picudo Prugnolo Gentile
Refosco Ribolla Gialla Riesling Rkatsiteli Rolle Rondinella Roussanne Ruché Sagrantino Saint Laurent Sangiovese Saperavi Savagnin
Schiava Scheurebe Sciaccerellu Sémillon Semillon Silvaner Sylvaner Spätburgunder Syrah Shiraz Tannat Tempranillo Teroldego Tinta Roriz
Barroca Cão Tinto Fino Touriga Nacional Franca Trebbiano Treixadura Trousseau Turbiana Uva Rara Verdejo Verdelho Verdicchio Verduzzo
Vermentino Vernaccia Viognier Viura Vranac Weissburgunder Welschriesling Xarel·lo Xarello Xinomavro Zierfandler Rotgipfler Zinfandel
Zweigelt Roter Veltliner Gelber Muskateller Sauvignonasse Tocai Feteasca Neagra Alba Regala Kadarka Kékfrankos Mavrud Plavina Babić
Alsace Grand Cru Crémant Bordeaux Supérieur Médoc Haut Listrac Moulis Saint Estèphe Julien Pauillac Margaux Graves Pessac Léognan
Sauternes Barsac Entre Deux Mers Côtes Blaye Bourg Castillon Francs Fronsac Canon Pomerol Lalande Émilion Montagne Lussac Puisseguin
Bourgogne Hautes Nuits Beaune Chablis Premier Petit Irancy Saint Bris Marsannay Fixin Gevrey Chambertin Morey Denis Chambolle Musigny
Vougeot Clos Vosne Romanée Flagey Échezeaux Nuits Georges Aloxe Corton Charlemagne Savigny Chorey Pernand Vergelesses Pommard Volnay
Monthélie Auxey Duresses Meursault Puligny Montrachet Chassagne Saint Aubin Santenay Maranges Rully Mercurey Givry Montagny Mâcon
Mâconnais Pouilly Fuissé Vinzelles Loché Viré Clessé Véran Beaujolais Villages Brouilly Chénas Chiroubles Fleurie Juliénas Morgon
Moulin Vent Régnié Amour Champagne Blanc Blancs Noirs Rosé Brut Nature Extra Sec Demi Millésime Millésimé Cuvée Prestige Réserve
Loire Muscadet Sèvre Maine Anjou Savennières Coteaux Layon Quarts Chaume Bonnezeaux Saumur Champigny Chinon Bourgueil Nicolas
Vouvray Montlouis Touraine Sancerre Pouilly Fumé Menetou Salon Quincy Reuilly Cheverny Rhône Côte Rôtie Condrieu Château Grillet
Hermitage Crozes Joseph Cornas Péray Ventoux Luberon Gigondas Vacqueyras Rasteau Cairanne Vinsobres Beaumes Venise Lirac Tavel
Châteauneuf Pape Costières Nîmes Grignan Adhémar Languedoc Roussillon Corbières Boutenac Fitou Minervois Livinière Faugères Saint
Chinian Pic Loup Terrasses Larzac Pézenas Picpoul Pinet Limoux Blanquette Collioure Banyuls Maury Rivesaltes Provence Bandol Cassis
Bellet Palette Varois Aix Baux Corse Ajaccio Patrimonio Sud Ouest Cahors Madiran Pacherenc Vic Bilh Jurançon Irouléguy Gaillac
Fronton Buzet Bergerac Monbazillac Pécharmant Marmandais Jura Arbois Étoile Vin Jaune Paille Savoie Bugey Roussette Chignin Apremont
Vin France Pays Oc Gascogne Appellation Origine Contrôlée Protégée Mis Bouteille Domaine Château Clos Mas Cave Coopérative Vigneron
Vignerons Vieilles Vignes Lieu Dit Monopole Récoltant Manipulant Négociant Élevé Fût Chêne
Piemonte Barolo Barbaresco Langhe Roero Gattinara Ghemme Asti Alba Dogliani Nizza Monferrato Gavi Erbaluce Caluso Valtellina
Superiore Sforzato Sfursat Franciacorta Lugana Oltrepò Pavese Valpolicella Ripasso Amarone Recioto Soave Bardolino Custoza Prosecco
Valdobbiadene Conegliano Asolo Piave Friuli Collio Colli Orientali Isonzo Grave Trentino Alto Adige Südtirol Teroldego Rotaliano
Emilia Romagna Lambrusco Sorbara Grasparossa Salamino Toscana Chianti Classico Rufina Colli Senesi Brunello Montalcino Rosso
Vino Nobile Montepulciano Morellino Scansano Bolgheri Sassicaia Carmignano Vernaccia Gimignano Maremma Montecucco Umbria Montefalco
Sagrantino Orvieto Torgiano Marche Verdicchio Castelli Jesi Matelica Conero Piceno Abruzzo d'Abruzzo Colline Teramane Lazio Frascati
Campania Taurasi Greco Tufo Fiano Avellino Falerno Massico Irpinia Puglia Salice Salentino Primitivo Manduria Gioia Colle Castel
Monte Basilicata Aglianico Vulture Calabria Cirò Sicilia Etna Cerasuolo Vittoria Marsala Pantelleria Sardegna Cannonau Vermentino
Gallura Carignano Sulcis Denominazione Origine Controllata Garantita Indicazione Geografica Tipica Riserva Superiore Classico Gran
Selezione Vendemmia Tardiva Passito Appassimento Imbottigliato Origine Tenuta Cantina Cantine Azienda Agricola Fattoria Podere Castello
Villa Vigna Vigneto Cru Rosato Bianco Rosso Nero Spumante Frizzante Metodo Classico Dosaggio Zero
Rioja Alavesa Alta Oriental Ribera Duero Toro Rueda Bierzo Rías Baixas Ribeiro Ribeira Sacra Valdeorras Monterrei Txakoli Getariako
Navarra Somontano Calatayud Campo Borja Cariñena Priorat Montsant Penedès Cava Terra Alta Costers Segre Empordà Conca Barberà
Tarragona Alella Pla Bages Jumilla Yecla Alicante Bullas Valencia Utiel Requena Manchuela Mancha Valdepeñas Almansa Méntrida Madrid
Jerez Xérès Sherry Manzanilla Sanlúcar Barrameda Fino Amontillado Oloroso Palo Cortado Cream Montilla Moriles Málaga Sierras
Denominación Origen Calificada Crianza Reserva Gran Joven Roble Barrica Vendimia Cosecha Bodega Bodegas Viñedo Viñedos Pago Finca
Tinto Blanco Rosado Seco Dulce Espumoso
Douro Porto Port Vinho Verde Dão Bairrada Alentejo Lisboa Tejo Setúbal Península Madeira Colares Bucelas Ruby Tawny Vintage LBV
Quinta Herdade Adega Tinto Branco Garrafeira Reserva Colheita Denominação Origem Controlada
Mosel Saar Ruwer Rheingau Rheinhessen Pfalz Nahe Ahr Mittelrhein Franken Baden Württemberg Sachsen Saale Unstrut Hessische
Bergstraße Qualitätswein Prädikatswein Kabinett Spätlese Auslese Beerenauslese Trockenbeerenauslese Eiswein Trocken Halbtrocken
Feinherb Lieblich Grosses Gewächs Erste Lage Grosse Lage Gutswein Ortswein Weingut Winzer Sekt Riesling Bernkastel Piesport Ürzig
Wehlen Graach Brauneberg Erden Zeltingen Johannisberg Rüdesheim Hochheim Forst Deidesheim Wachenheim
Wachau Kamptal Kremstal Traisental Wagram Weinviertel Carnuntum Thermenregion Leithaberg Neusiedlersee Burgenland Mittelburgenland
Eisenberg Rosalia Steiermark Südsteiermark Vulkanland Weststeiermark Wien Wiener Gemischter Satz Smaragd Federspiel Steinfeder DAC
Ried Reserve Langenlois Kremser Spitz Weissenkirchen Dürnstein Loiben Wein Österreich Austria
Tokaji Tokaj Aszú Szamorodni Eger Bikavér Villány Somló Badacsony Szekszárd Wachau Slovenija Goriška Brda Vipava Istria Dalmatia
Santorini Naoussa Nemea Mantinia Macedonia Kakheti Qvevri Bekaa Lebanon Israel Galilee Golan
Napa Valley Sonoma Russian River Carneros Alexander Dry Creek Anderson Mendocino Paso Robles Santa Barbara Ynez Rita Hills Lodi
Central Coast Monterey Lucia Highlands Cruz Mountains Oakville Rutherford Stags Leap Calistoga Howell Mountain Spring Mount Veeder
Oregon Willamette Dundee Washington Columbia Walla Yakima Finger Lakes Niagara Okanagan Ontario
Mendoza Luján Cuyo Valle Uco Salta Cafayate Patagonia Neuquén Maipo Colchagua Cachapoal Casablanca Leyda Maule Itata Aconcagua
Limarí Elqui Rapel Curicó Uruguay Canelones
Barossa Eden McLaren Vale Clare Coonawarra Padthaway Adelaide Hills Yarra Mornington Peninsula Margaret River Hunter Mudgee
Rutherglen Heathcote Grampians Geelong Tasmania Marlborough Hawke's Bay Martinborough Central Otago Waipara Gisborne Nelson
Stellenbosch Swartland Paarl Franschhoek Constantia Elgin Walker Bay Hemel Aarde Robertson Cape Western
Estate Winery Vineyard Vineyards Cellars Reserve Single Old Vines Bottled Produced Product Grand Cuvée Selection Sélection
`;
