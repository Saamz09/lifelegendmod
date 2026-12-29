'use strict';
// Les noms des comptes de Kop, pays par pays (2026-12-27, un joueur : « manque de réalisme dans les noms des utilisateurs
// en fonction des ligues »). Avant, onze pays étaient reconnus au nom de leur championnat et tous les autres prenaient des
// prénoms français : un supporter égyptien s'appelait Romain. Le pays d'un club vient maintenant du jeu (nations.js) ;
// chaque pays a ici sa famille de noms : prénoms, noms de famille, pseudos de supporters, mots du foot pour les pseudos
// et façons de nommer une page de supporters. Écrits en alphabet latin, comme ces comptes le font pour être lus partout.
// Les noms de famille ne forment jamais le nom d'un joueur ou d'un journaliste connu avec un prénom de la même liste.

const l = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

// first : prénoms ; last : noms de famille ; nick : pseudos ; ball : mots du foot collés à un prénom ; pages : pages de
// supporters ({c} : le club).
const FAMILIES = {
  us: { first: l('Tyler,Brandon,Kyle,Austin,Cody,Logan,Mason,Hunter,Chase,Trevor,Derek,Brian,Eric,Jason,Justin,Zach,Caleb,Dylan,Ethan,Noah,Jake,Cole,Garrett,Marcus,Darnell,Jamal,Luis,Jose,Miguel,Diego,Carlos,Ashley,Brittany,Kayla,Madison,Taylor,Lauren,Alyssa,Megan,Jasmine,Sofia,Maria,Hailey,Paige,Brooke,Morgan'),
    last: l('Miller,Johnson,Peterson,Reynolds,Sanders,Hayes,Coleman,Brooks,Foster,Griffin,Hudson,Garcia,Ramirez,Nguyen,Whitaker,Becker'),
    nick: l('Upper 90,Tailgate FC,Section 108,Soccer Dad,Extra Time,Golazo Guy,Capo Stand,Away Section'), ball: l('Soccer,Footy,FC'), pages: l('{c} Nation,{c} Daily,Everything {c},{c} Supporters') },
  ca: { first: l('Tyler,Connor,Liam,Ethan,Owen,Logan,Cody,Brett,Curtis,Derek,Travis,Mitchell,Wyatt,Devon,Harjit,Gurpreet,Arjun,Wei,Kevin,Andre,Jerome,Mathieu,Étienne,Félix,Olivier,Xavier,Sébastien,Emily,Madison,Hailey,Brooke,Jenna,Kelsey,Meghan,Simran,Priya,Mei,Chloé,Camille,Gabrielle,Maude,Noah,Lucas,Riley,Jordan,Alexa'),
    last: l('MacDonald,Campbell,Tremblay,Gagnon,Singh,Chen,Fraser,Morrison,Sinclair,Bouchard,Pelletier,Dhillon,Wong,Leblanc,McKenzie,Patterson'),
    nick: l('Maple Kick,Section 13,Double Double FC,Prairie Ultra,Snow Pitch,Frozen Terrace,Capo Eh,Supporters End'), ball: l('Soccer,Footy,FC'), pages: l('{c} Nation,{c} Supporters,{c} Daily,Everything {c}') },
  sc: { first: l('Callum,Ewan,Fraser,Hamish,Angus,Rory,Finlay,Struan,Craig,Gordon,Graeme,Kenny,Stuart,Alasdair,Blair,Scott,Lewis,Cameron,Duncan,Murdo,Iain,Gregor,Davie,Shug,Eilidh,Isla,Kirsty,Mhairi,Morag,Catriona,Ailsa,Lorna,Shona,Heather,Rhona,Fiona,Skye,Aileen'),
    last: l('MacLeod,Buchanan,Drummond,Lockhart,Munro,Geddes,Rennie,Baird,Cairns,Dunlop,Gillies,Sutherland,Ogilvie,Laidlaw'),
    nick: l('Pie And Bovril,Wee Terrace,Jumpers For Goalposts,Dreich Saturday,The Shed End,Gallus Winger,Row Z'), ball: l('Fitba,Footy,FC'), pages: l('{c} Fans,{c} Daily,The {c} Blether,{c} Support') },
  ie: { first: l('Seán,Conor,Cian,Eoin,Oisín,Declan,Ciarán,Darragh,Fergal,Padraig,Colm,Donal,Brendan,Shane,Cormac,Niall,Ruairí,Tadhg,Dermot,Killian,Eamon,Liam,Barry,Aoife,Niamh,Ciara,Siobhán,Sinéad,Róisín,Orla,Gráinne,Caoimhe,Aisling,Clodagh,Maeve,Deirdre,Emer,Una'),
    last: l('Byrne,Kinsella,Brennan,Gallagher,Doherty,Nolan,Quigley,Tierney,Foley,Kavanagh,Lynch,Moran,Rooney,Sweeney'),
    nick: l('Grand Stretch,The Craic End,Friday Night Lights,Jodi Stand,Up The Pitch,Sideline Eye,Mighty Away Day'), ball: l('Footy,Ball,FC'), pages: l('{c} Fans,{c} Daily,Everything {c},{c} Supporters') },
  au: { first: l('Lachlan,Jack,Cooper,Riley,Angus,Mitch,Shane,Brayden,Jarrod,Bruce,Damo,Darcy,Tyson,Jayden,Nikos,Con,Dimitri,Marko,Luka,Tariq,Minh,Tane,Wiremu,Hemi,Matilda,Isla,Chloe,Tahlia,Jess,Kirra,Bronte,Georgia,Mia,Aroha,Tegan,Bree,Imogen,Zara'),
    last: l('Mitchell,Hargreaves,Papadakis,Nguyen,Walsh,Dawson,Kovacic,Thompson,Barlow,Pickering,Hughes,Te Aho,Ferraro,Whelan'),
    nick: l('Cove Voice,Active Area,Sausage Sizzle,Sunday Arvo,Top Bin Straya,Flare End,Esky Ultra'), ball: l('Football,Soccer,Ball'), pages: l('{c} Fans,{c} Daily,{c} Active,Everything {c}') },
  cb: { first: l('Andre,Damion,Kemar,Oshane,Ricardo,Jermaine,Devon,Tyrone,Dwayne,Romario,Shamar,Kevon,Akeem,Junior,Leroy,Winston,Desmond,Marlon,Keston,Jamal,Shanice,Kerry-Ann,Tamika,Alicia,Renee,Shelly-Ann,Keisha,Simone,Nadine,Latoya,Crystal,Asha,Rochelle,Toni-Ann'),
    last: l('Campbell,Brown,Clarke,Joseph,Charles,Francis,Baptiste,Morgan,Henry,Grant,Mohammed,Alexander,Gordon,Stewart'),
    nick: l('Reggae Terrace,Island Baller,Yard Football,Sunshine FC,Big Match Riddim,Cage Football'), ball: l('Football,Baller,FC'), pages: l('{c} Fans,{c} Daily,{c} Family') },

  br: { first: l('João,Pedro,Lucas,Gabriel,Matheus,Rafael,Felipe,Thiago,Bruno,Gustavo,Leandro,Rodrigo,Anderson,Wellington,Wesley,Diego,Caio,Vinícius,Murilo,Renan,Douglas,Jefferson,Fábio,Marcelo,Cláudio,Júlio,Everton,Igor,Ana,Mariana,Juliana,Camila,Bruna,Larissa,Fernanda,Letícia,Amanda,Jéssica,Rafaela,Bianca,Patrícia,Tainá,Priscila,Luana,Beatriz,Débora'),
    last: l('Ferraz,Santos,Oliveira,Souza,Pereira,Almeida,Nascimento,Brandão,Rocha,Cavalcanti,Moraes,Freitas,Batista,Nogueira,Siqueira,Campos'),
    nick: l('Resenha FC,Arquibancada,Boleiro Raiz,Várzea Raiz,Geral do Povo,Radinho de Pilha,Domingo de Futebol,Bola na Rede'), ball: l('Fut,Futebol,Boleiro'), pages: l('Torcida {c},{c} Mil Grau,Tudo {c},{c} Notícias') },
  ar: { first: l('Facundo,Matías,Nicolás,Tomás,Agustín,Santiago,Joaquín,Franco,Ezequiel,Gonzalo,Lautaro,Bautista,Ignacio,Maximiliano,Leandro,Damián,Hernán,Marcelo,Gustavo,Rubén,Walter,Diego,Cristian,Emiliano,Mauro,Thiago,Camila,Florencia,Agustina,Micaela,Rocío,Antonella,Milagros,Julieta,Sol,Candela,Valentina,Lucía,Belén,Daiana,Carolina,Soledad'),
    last: l('Gómez,Fernández,Luna,Benítez,Ibáñez,Sosa,Quiroga,Pereyra,Ledesma,Ojeda,Villalba,Cardozo,Aguirre,Leiva,Bianchi,Rossi'),
    nick: l('Paravalancha,Tablón,Picado,Potrero,La Previa,Alambrado,Domingo de Cancha,Tercer Tiempo,Mate y Fútbol'), ball: l('Futbol,Fulbo,Gol'), pages: l('Pasión {c},{c} de Primera,Todo {c},Hinchada {c}') },
  mx: { first: l('Memo,Beto,Chuy,Paco,Toño,Alejandro,Eduardo,Ricardo,Fernando,Arturo,Raúl,Jorge,Héctor,Óscar,Iván,Omar,Ulises,Emiliano,Santiago,Diego,Luis,Gerardo,Rodrigo,Israel,Adrián,Lupita,Fernanda,Daniela,Ximena,Karla,Alejandra,Mariana,Brenda,Paola,Regina,Itzel,Yareli,Citlali,Jimena,Valeria,Montse,Rosy'),
    last: l('Hernández,Ramírez,Flores,Morales,Cruz,Reyes,Ortiz,Chávez,Guerrero,Salazar,Mendoza,Juárez,Ibarra,Cervantes'),
    nick: l('La Porra,Cascarita,Llano de Fútbol,Tacos y Goles,El Tri Colado,Gradas y Chelas,Media Cancha,Último Minuto'), ball: l('Futbol,Fut,Gol'), pages: l('Todo {c},{c} al Minuto,Afición {c},Pasión {c}') },
  la: { first: l('Andrés,Camilo,Sebastián,Juan,Felipe,Jhon,Yeison,Brayan,Kevin,Cristóbal,Rodrigo,Benjamín,Vicente,Matías,Renzo,Jefferson,Luis,José,Carlos,Édgar,Wilmer,Yordy,Óscar,Marvin,Selvin,Rolando,Daniela,Valentina,Catalina,Natalia,Luisa,Paola,Yuliana,Constanza,Javiera,Milagros,Fiorella,Gabriela,Karen,Leidy,María,Carolina'),
    last: l('Rojas,Vargas,Castillo,Quispe,Mamani,Muñoz,Contreras,Cárdenas,Restrepo,Mosquera,Zambrano,Cedeño,Araya,Solís,Paredes,Valencia'),
    nick: l('La Barra,Cancha Chica,Fútbol y Empanadas,Pichanga,Grada Popular,Gol de Media Cancha,Domingo Futbolero'), ball: l('Futbol,Fut,Gol'), pages: l('Todo {c},{c} al Día,Hinchada {c},Pasión {c}') },

  at: { first: l('Lukas,Tobias,Florian,Matthias,Stefan,Michael,Bernhard,Gernot,Wolfgang,Franz,Sepp,Hannes,Günther,Manuel,Philipp,Dominik,Kevin,Raphael,Emir,Milos,Katharina,Magdalena,Theresa,Verena,Bettina,Viktoria,Julia,Nina,Sabine,Marlene,Selma,Hanna'),
    last: l('Gruber,Huber,Pichler,Steiner,Moser,Leitner,Hofer,Eder,Berger,Wallner,Auer,Lechner,Haas,Reiter'),
    nick: l('Westkurve,Leberkas Ultra,Stehplatz Ost,Abseits is wurscht,Kaffeehaus Kick,Fanblock,Doppelpass'), ball: l('Fussball,Kick,Tor'), pages: l('{c} Fans,Alles {c},{c} Kurve') },
  ch: { first: l('Lukas,Reto,Urs,Beat,Fabian,Pascal,Marco,Sandro,Nico,Jan,Simon,Yannick,Loïc,Grégory,Bastien,Damien,Ueli,Dario,Luca,Arben,Driton,Emre,Sandra,Nadine,Céline,Fabienne,Anja,Corinne,Mélanie,Aline,Chiara,Laura,Vlora,Livia'),
    last: l('Müller,Meier,Schmid,Keller,Brunner,Baumann,Hofmann,Gerber,Bianchi,Favre,Rochat,Krasniqi,Zürcher,Wyss'),
    nick: l('Muttenzer Block,Cervelat FC,Stehplatz,Virage Nord,Kurve Ost,Apéro und Fussball'), ball: l('Fussball,Foot,Tschutte'), pages: l('{c} Fans,Alles {c},{c} News') },
  pl: { first: l('Kamil,Mateusz,Bartek,Łukasz,Paweł,Tomek,Piotr,Krzysztof,Michał,Marcin,Damian,Dawid,Rafał,Maciej,Wojtek,Grzegorz,Adrian,Szymon,Jakub,Przemek,Sławek,Karol,Ola,Kasia,Magda,Natalia,Ania,Karolina,Agnieszka,Monika,Patrycja,Weronika,Zuzia,Gosia,Justyna,Dominika'),
    last: l('Nowak,Kowalski,Wiśniewski,Wójcik,Górski,Jabłoński,Kaczmarek,Woźniak,Dąbrowski,Mazur,Krawczyk,Pawlak,Sikora,Baran'),
    nick: l('Żyleta Głos,Trybuna Wschód,Kiełbasa i Gol,Piłka Nożna PL,Spalony,Okręgówka,Sektor Gości'), ball: l('Pilka,Gol,Kibic'), pages: l('{c} Kibice,Wszystko o {c},{c} News') },
  cz: { first: l('Jakub,Tomáš,Honza,Petr,Martin,Ondra,Lukáš,Marek,Vojta,Filip,David,Michal,Radek,Pavel,Zdeněk,Jirka,Milan,Peter,Juraj,Marián,Matej,Tereza,Lucie,Kateřina,Veronika,Eliška,Barbora,Jana,Markéta,Zuzana,Lenka,Katka,Nikola'),
    last: l('Novák,Svoboda,Dvořák,Procházka,Kučera,Veselý,Horák,Pokorný,Marek,Fiala,Sedláček,Kováč,Horváth,Beneš'),
    nick: l('Kotel Sever,Pivo a Fotbal,Ofsajd,Klobása na Tribuně,Tribuna Východ,Nastavení'), ball: l('Fotbal,Gol,Mic'), pages: l('{c} Fans,Vše o {c},{c} Fanoušci') },
  hu: { first: l('Bence,Máté,Gergő,Balázs,Zoltán,Attila,Gábor,Péter,Tamás,Dániel,Ádám,László,István,Csaba,Norbert,Levente,Dávid,Krisztián,Ákos,Zsolt,Milán,Réka,Zsófia,Eszter,Anna,Dóra,Viktória,Nóra,Kata,Petra,Ildikó,Boglárka,Fanni'),
    last: l('Bíró,Kovács,Tóth,Szabó,Horváth,Varga,Kiss,Molnár,Németh,Farkas,Balogh,Papp,Lakatos,Juhász'),
    nick: l('B Közép,Lángos és Foci,Lesgól,Szotyi FC,Vendégszektor,Kilencven Perc'), ball: l('Foci,Gol,Labda'), pages: l('{c} Szurkolók,{c} Hírek,{c} Fans') },
  ro: { first: l('Andrei,Alexandru,Mihai,Bogdan,Cristian,Florin,Ionuț,Marius,Adrian,Răzvan,Vlad,Ștefan,Gabriel,Radu,Cătălin,Dragoș,Gheorghe,Sorin,Laurențiu,Robert,Denis,Ioana,Andreea,Maria,Elena,Alina,Roxana,Bianca,Diana,Raluca,Mihaela,Larisa,Simona'),
    last: l('Popescu,Ionescu,Dumitru,Stan,Gheorghiu,Stoica,Neagu,Tudor,Dobre,Barbu,Nistor,Munteanu,Rusu,Ciobanu'),
    nick: l('Peluza Nord,Seminte si Fotbal,Ofsaid,Galeria Mare,Mici si Goluri,Prelungiri'), ball: l('Fotbal,Gol,Minge'), pages: l('{c} Suporteri,Totul despre {c},{c} News') },
  bg: { first: l('Georgi,Ivan,Dimitar,Nikolay,Petar,Hristo,Stoyan,Martin,Kaloyan,Plamen,Todor,Vasil,Boris,Emil,Krasimir,Borislav,Viktor,Aleksandar,Goran,Bojan,Zoran,Maria,Elena,Desislava,Ivana,Gergana,Viktoria,Petya,Teodora,Radostina,Silvia,Kristina'),
    last: l('Ivanov,Georgiev,Dimitrov,Yordanov,Nikolov,Hristov,Stoyanov,Todorov,Iliev,Vasilev,Angelov,Kolev,Marinov,Trajkov'),
    nick: l('Sektor G,Kebapche FC,Zasada,Agitkata,Severna Tribuna,Dobaveno Vreme'), ball: l('Futbol,Gol,Topka'), pages: l('{c} Fans,Vsichko za {c},{c} Novini') },
  yu: { first: l('Marko,Nikola,Luka,Ivan,Stefan,Miloš,Aleksandar,Dušan,Vladimir,Bojan,Goran,Zoran,Dejan,Ante,Josip,Mate,Tomislav,Hrvoje,Domagoj,Dino,Edin,Haris,Amar,Matej,Žiga,Rok,Jure,Ana,Jelena,Milica,Ivana,Marija,Petra,Lucija,Katarina,Tijana,Maja,Nina,Amra,Teodora'),
    last: l('Jovanović,Petrović,Nikolić,Marković,Horvat,Kovačević,Babić,Marić,Perković,Novak,Knežević,Tomić,Hadžić,Zupan'),
    nick: l('Istok Tribina,Kafana i Fudbal,Ofsajd,Ćevapi FC,Zapadna Strana,Nadoknada,Baklja'), ball: l('Fudbal,Gol,Lopta'), pages: l('{c} Navijači,Sve o {c},{c} Fans') },
  al: { first: l('Arben,Blerim,Dritan,Ardit,Erion,Gentian,Besnik,Ilir,Florian,Kledi,Endri,Altin,Bujar,Agron,Driton,Liridon,Valon,Granit,Albin,Shpend,Elira,Arta,Blerta,Mirela,Drita,Erjona,Vlora,Besa,Teuta,Anisa,Rina,Fjolla'),
    last: l('Hoxha,Shehu,Krasniqi,Gashi,Rama,Kola,Marku,Leka,Dervishi,Bytyqi,Morina,Prifti'),
    nick: l('Tifozat,Kafe dhe Futboll,Pozicion Jashte Loje,Tribuna Jugore,Shqiponja FC'), ball: l('Futboll,Gol,Top'), pages: l('{c} Tifozat,Gjithcka {c},{c} Fans') },
  ua: { first: l('Oleksandr,Andriy,Serhiy,Dmytro,Taras,Bohdan,Mykola,Yuriy,Volodymyr,Ihor,Vitaliy,Maksym,Denys,Artem,Roman,Nazar,Ostap,Yevhen,Vladyslav,Oleh,Olena,Iryna,Oksana,Natalia,Yulia,Kateryna,Anastasia,Sofia,Daryna,Solomiya,Tetiana,Khrystyna'),
    last: l('Shevchuk,Kovalenko,Bondarenko,Tkachenko,Kravchenko,Oliynyk,Lysenko,Melnyk,Savchenko,Rudenko,Marchenko,Moroz,Polishchuk'),
    nick: l('Sektor Skhid,Borshch FC,Ofsaid,Futbolna Dusha,Trybuna Lviv,Dodanyi Chas'), ball: l('Futbol,Gol,Myach'), pages: l('{c} Fans,{c} Novyny,Vse pro {c}') },
  bt: { first: l('Jonas,Lukas,Tomas,Mantas,Andrius,Darius,Karolis,Rokas,Edgars,Janis,Kristaps,Martins,Artis,Raivis,Tanel,Kristjan,Siim,Rasmus,Marten,Ott,Ieva,Gabija,Austeja,Laura,Anna,Liga,Kristine,Elina,Kadri,Triin,Liis,Maarja'),
    last: l('Kazlauskas,Petrauskas,Jankauskas,Berzins,Ozols,Kalnins,Liepa,Tamm,Saar,Kask,Sepp,Magi,Balodis'),
    nick: l('Baltic Terrace,Amber Kick,Rinktine,Sidrunifutbol,Tribune Baltic'), ball: l('Futbol,Jalgpall,Gol'), pages: l('{c} Fans,{c} News,{c} Supporters') },
  ge: { first: l('Giorgi,Levan,Irakli,Davit,Nika,Luka,Zurab,Lasha,Vakhtang,Beka,Sandro,Tornike,Armen,Hayk,Tigran,Gevorg,Narek,Aram,Nino,Mariam,Ana,Tamar,Salome,Eka,Natia,Ketevan,Ani,Lilit,Anahit,Mane'),
    last: l('Beridze,Kapanadze,Gelashvili,Maisuradze,Lomidze,Giorgadze,Tsiklauri,Petrosyan,Hakobyan,Sargsyan,Grigoryan,Harutyunyan'),
    nick: l('Khachapuri FC,Tbilisi Tribune,Supra Football,Kavkaz Kick,Offside Ge'), ball: l('Football,Gol,Burti'), pages: l('{c} Fans,{c} News,{c} Supporters') },
  se: { first: l('Erik,Johan,Oskar,Viktor,Gustav,Linus,Anton,Axel,Albin,Simon,Mattias,Fredrik,Henrik,Niklas,Pontus,Jesper,Robin,Kalle,Lasse,Ali,Amir,Elsa,Maja,Klara,Ebba,Linnea,Sara,Frida,Hanna,Malin,Emma,Ida,Moa'),
    last: l('Andersson,Johansson,Karlsson,Nilsson,Eriksson,Lindqvist,Bergström,Sandberg,Lundgren,Holm,Nyström,Ekström,Söderberg'),
    nick: l('Norra Stå,Korv och Fotboll,Allsvensk Kväll,Offside Sverige,Sista Minuten,Bortaklacken'), ball: l('Fotboll,Boll,Mal'), pages: l('{c} Fans,Allt om {c},{c} Nytt') },
  no: { first: l('Ole,Lars,Magnus,Henrik,Sander,Kristian,Eirik,Jonas,Marius,Håkon,Sindre,Tor,Bjørn,Espen,Vegard,Morten,Petter,Stian,Mats,Aksel,Trond,Ingrid,Silje,Marte,Astrid,Maren,Tuva,Solveig,Hanne,Kristin,Vilde,Thea,Nora'),
    last: l('Hansen,Johansen,Olsen,Larsen,Dahl,Haugen,Hagen,Solberg,Bakken,Lie,Strand,Moen,Eide'),
    nick: l('Pølse på Tribunen,Fjellfotball,Klanen Nord,Offside Norge,Overtid,Bortebenken'), ball: l('Fotball,Ball,Mal'), pages: l('{c} Fans,Alt om {c},{c} Nytt') },
  fi: { first: l('Mikko,Juha,Antti,Ville,Janne,Jari,Teemu,Lauri,Eetu,Aleksi,Joonas,Petri,Sami,Tuomas,Kalle,Niko,Riku,Matti,Olli,Topi,Anna,Laura,Sanna,Emilia,Noora,Heidi,Jenni,Katja,Aino,Venla,Riikka,Salla'),
    last: l('Korhonen,Virtanen,Mäkinen,Nieminen,Laine,Heikkinen,Koskinen,Järvinen,Lehtonen,Saarinen,Salminen,Turunen'),
    nick: l('Makkaraperunat,Futisilta,Paitsio,Pohjoiskaarre,Lisäaika,Katsomon Ääni'), ball: l('Futis,Maali,Pallo'), pages: l('{c} Fanit,Kaikki {c},{c} Uutiset') },
  is: { first: l('Jón,Gunnar,Ólafur,Einar,Kristján,Aron,Arnar,Birkir,Hörður,Ragnar,Sigurður,Bjarni,Stefán,Viðar,Alfreð,Kári,Guðrún,Anna,Sigríður,Kristín,Helga,Katrín,Ragnheiður,Eva,Hildur,Birna,Sara,Ásta'),
    last: l('Jónsson,Pálsson,Ólafsson,Einarsson,Kristjánsson,Arnarsson,Björnsson,Stefánsson,Helgason,Magnússon'),
    nick: l('Vikingaklapp,Tólfan Rödd,Norðurstúka,Fótboltakvöld,Pylsa og Mark'), ball: l('Fotbolti,Mark,Bolti'), pages: l('{c} Fans,{c} News') },
  il: { first: l('Omer,Itay,Yossi,Amit,Eyal,Roi,Nir,Guy,Idan,Tal,Shai,Moshe,Avi,Eran,Lior,Dor,Samer,Ahmad,Noa,Shira,Maya,Yael,Tamar,Hila,Michal,Adi,Inbar,Rotem,Liat,Dana'),
    last: l('Cohen,Levi,Mizrahi,Peretz,Biton,Dahan,Avraham,Friedman,Azulay,Katz,Malka,Gabay'),
    nick: l('Yatzia Tzafon,Garinim FC,Nivdal,Shaar Shmone,Derby Night'), ball: l('Football,Kadur,Gol'), pages: l('{c} Fans,{c} News,{c} Supporters') },

  ma: { first: l('Karim,Yassine,Mehdi,Amine,Rachid,Nabil,Sofiane,Walid,Hamza,Bilal,Ayoub,Zakaria,Reda,Hicham,Mourad,Khaled,Farid,Tarek,Oussama,Aymen,Anis,Ilan,Nassim,Lotfi,Abdelhak,Djamel,Salah,Adel,Marouane,Skander,Amina,Khadija,Meriem,Salma,Imane,Nadia,Rania,Ines,Houda,Sanaa,Yasmine,Asma,Lamia,Chaima,Hajar,Wafa'),
    last: l('Benali,Haddad,Mansouri,Belkacem,Bouazza,Cherif,Khelifi,Amrani,Alaoui,Trabelsi,Jaziri,Ouali,Zerrouki,Saïdi,Hamdi,Gharbi'),
    nick: l('Virage Oued,Curva Est,Atay et Foot,Houma FC,Ould Derb,Fumigène,Tifo Maghreb,Taxi Stade,Café du Derby'), ball: l('Foot,Koora,Ballon'), pages: l('Actu {c},Ultras {c},{c} News,100% {c}') },
  eg: { first: l('Ahmed,Mohamed,Mahmoud,Mostafa,Omar,Youssef,Karim,Hossam,Tamer,Amr,Sherif,Hany,Islam,Khaled,Wael,Ramy,Ibrahim,Ziad,Seif,Marwan,Hazem,Essam,Ashraf,Bassem,Magdy,Nour,Mariam,Yasmin,Dina,Aya,Salma,Heba,Mona,Rana,Sara,Menna,Habiba,Doaa,Shaimaa,Eman'),
    last: l('Helmy,Abdelrahman,Mansour,Fathy,Shawky,Gaber,Ramadan,Sayed,Fouad,Tawfik,Nassar,Halim,Badawy,Kamel'),
    nick: l('Talta Shemal,Ahwa we Koora,Koshary FC,Bein El Shotein,Derby El Qahera,El Modarag'), ball: l('Koora,Gol,Football'), pages: l('{c} Fans,Akhbar {c},{c} News,Koll {c}') },
  gulf: { first: l('Abdullah,Fahad,Khalid,Saud,Faisal,Turki,Nasser,Sultan,Bandar,Majed,Saad,Hamad,Rashid,Salem,Mansour,Yousef,Ali,Hassan,Hussein,Mustafa,Haider,Omar,Zaid,Tariq,Laith,Anas,Mazen,Rami,Noura,Reem,Hessa,Lama,Maha,Dana,Layan,Sarah,Fatimah,Shahad,Zainab,Rana'),
    last: l('Alharbi,Alotaibi,Alqahtani,Alshammari,Alghamdi,Almutairi,Alsubaie,Alketbi,Almansoori,Khoury,Haddadin,Aljubouri,Alzahrani,Alenezi'),
    nick: l('Modarraj 12,Gahwa w Koora,Sahrat Koora,Dakhel El Sundoog,Derby Night,Ultras Khaleej'), ball: l('Koora,Gol,Sport'), pages: l('{c} Fans,Akhbar {c},{c} News,Ashaq {c}') },
  ir: { first: l('Ali,Reza,Mehdi,Amir,Hossein,Saeed,Hamed,Milad,Arash,Behnam,Farhad,Majid,Mohsen,Navid,Omid,Peyman,Kaveh,Siavash,Sina,Vahid,Mahdi,Pouya,Zahra,Maryam,Sara,Negar,Niloofar,Parisa,Shirin,Mina,Elham,Fatemeh,Yasaman,Nazanin,Sahar'),
    last: l('Ahmadi,Mohammadi,Hosseini,Karami,Rezaei,Moradi,Jafari,Rahimi,Sadeghi,Esmaeili,Kazemi,Bagheri,Norouzi,Heidari'),
    nick: l('Tamashagar,Chai va Football,Jaygah 23,Gol Koochik,Derby Tehran,Vaghte Ezafe'), ball: l('Football,Gol,Toop'), pages: l('{c} Fans,Havadar {c},{c} News') },
  tk: { first: l('Elvin,Rashad,Orkhan,Farid,Tural,Kamran,Ruslan,Nurlan,Aidos,Yerlan,Daulet,Marat,Bekzod,Jasur,Sardor,Azizbek,Otabek,Rustam,Timur,Akmal,Aysel,Leyla,Gunel,Nigar,Aigerim,Dinara,Madina,Zarina,Nilufar,Kamila,Sevara,Asel'),
    last: l('Aliyev,Mammadov,Huseynov,Guliyev,Akhmetov,Suleimenov,Karimov,Rakhimov,Yusupov,Nazarov,Ismailov,Abdullaev'),
    nick: l('Plov FC,Tribuna Asia,Chay i Futbol,Steppe Kick,Dostlar'), ball: l('Futbol,Gol,Top'), pages: l('{c} Fans,{c} News,{c} Futbol') },
  sn: { first: l('Mamadou,Ousmane,Cheikh,Abdoulaye,Modou,Ibrahima,Moussa,Pape,Alioune,Babacar,Assane,Lamine,Seydou,Boubacar,Oumar,Adama,Souleymane,Amadou,Demba,Malick,Khadim,Issa,Bakary,Sékou,Fatou,Aminata,Awa,Mariama,Khady,Ndèye,Aïssatou,Coumba,Astou,Rokhaya,Binta,Djeneba,Kadiatou,Oumou'),
    last: l('Diop,Ndiaye,Fall,Sow,Niang,Thiam,Cissé,Diallo,Coulibaly,Tounkara,Sagna,Barry,Bah,Dramé,Sylla,Maïga'),
    nick: l('Thiéboudienne FC,Navétane,Terrain Sablé,Le 12e Lion,Attaya et Foot,Virage Teranga'), ball: l('Foot,Ballon,Goal'), pages: l('Actu {c},{c} News,Les Fans de {c},100% {c}') },
  ci: { first: l('Kouamé,Yao,Koffi,Kouassi,Konan,Serge,Franck,Wilfried,Stéphane,Hervé,Drissa,Bakary,Aboubacar,Lassina,Moussa,Hamed,Kodjo,Komlan,Edem,Rodrigue,Fabrice,Landry,Cédric,Aya,Akissi,Adjoua,Affoué,Mariam,Fatoumata,Grâce,Prisca,Carine,Afi,Ama,Clarisse,Estelle'),
    last: l('Kouassi,Koné,Ouattara,Bamba,Touré,Yao,Konan,Aka,Dosso,Fofana,Mensah,Agbeko,Zinsou,Soro'),
    nick: l('Garba FC,Maracana,Maquis du Foot,Attiéké Tactique,Virage Lagune,Le 12e Éléphant'), ball: l('Foot,Ballon,Goal'), pages: l('Actu {c},{c} News,Les Fans de {c},100% {c}') },
  cm: { first: l('Christian,Patrick,Serge,Hervé,Jean-Paul,Achille,Boris,Landry,Fabrice,Junior,Rodrigue,Arnaud,Ghislain,Trésor,Héritier,Dieumerci,Glody,Merveille,Chancel,Exaucé,Prince,Cédrick,Yannick,Brice,Nadège,Solange,Carine,Mireille,Grâce,Divine,Rachel,Naomie,Josiane,Laetitia,Ornella,Sandrine,Bénédicte'),
    last: l('Mbarga,Nkoulou,Fotso,Ngono,Essomba,Tchoumi,Kabongo,Ilunga,Mbuyi,Tshibangu,Mukendi,Makosso,Nguema,Moukoko'),
    nick: l('Ndombolo FC,Terrain Rouge,Le 12e Fauve,Beignets et Foot,Ambianceur du Stade,Virage Fleuve'), ball: l('Foot,Ballon,Goal'), pages: l('Actu {c},{c} News,Les Fans de {c},100% {c}') },
  ng: { first: l('Chinedu,Emeka,Tunde,Segun,Ifeanyi,Obinna,Kelechi,Uche,Femi,Kunle,Dayo,Musa,Ibrahim,Sani,Aminu,Chidi,Ikenna,Godwin,Sunday,Victor,Emmanuel,Samuel,Bayo,Nnamdi,Ngozi,Chioma,Amaka,Blessing,Funke,Bisi,Aisha,Zainab,Joy,Precious,Adaeze,Temitope,Yetunde,Ebere'),
    last: l('Okafor,Eze,Adeyemi,Balogun,Okoro,Nwosu,Bello,Ogunleye,Abubakar,Onyeka,Obi,Lawal,Chukwu,Adebayo'),
    nick: l('Jollof FC,Naija Baller,Viewing Centre,Monkey Post,Oga Coach,Suya Tactics,Eleven Aside'), ball: l('Ball,Footy,Baller'), pages: l('{c} Fans,{c} Naija,{c} Family,{c} Daily') },
  gh: { first: l('Kwame,Kofi,Kwasi,Yaw,Kojo,Kwabena,Kwaku,Fiifi,Nii,Selorm,Emmanuel,Isaac,Prince,Bernard,Richmond,Abdul,Fuseini,Sulley,Akosua,Ama,Abena,Adwoa,Efua,Esi,Afia,Gifty,Mavis,Priscilla,Patience,Linda,Naa,Rashida'),
    last: l('Mensah,Owusu,Ofori,Asante,Osei,Agyeman,Appiah,Amoah,Addo,Ansah,Quaye,Tetteh,Sarpong'),
    nick: l('Waakye FC,Colts Football,Gyama Stand,Chale Football,Sakora Pitch,Derby Accra'), ball: l('Ball,Football,Baller'), pages: l('{c} Fans,{c} Family,{c} Daily') },
  ea: { first: l('Juma,Hassan,Salum,Baraka,Emmanuel,Daniel,Kevin,Brian,Dennis,Otieno,Kamau,Mwangi,Kiprono,Omondi,Ochieng,Musa,Rashid,Abdi,Dawit,Yonas,Abel,Moses,Amina,Neema,Fatuma,Asha,Grace,Mercy,Wanjiku,Achieng,Faith,Joyce,Zawadi,Hawa,Upendo,Selam'),
    last: l('Mwakyusa,Mushi,Kimaro,Otieno,Kariuki,Njoroge,Wafula,Okello,Mugisha,Tesfaye,Bekele,Mohamed,Msuya,Kiptoo'),
    nick: l('Ugali FC,Banda Ball,Uwanja Stand,Chapati Tactics,Kijiweni,Derby Kariakoo'), ball: l('Soka,Football,Mpira'), pages: l('{c} Fans,Mashabiki {c},{c} Daily') },
  sa: { first: l('Thabo,Sipho,Bongani,Themba,Lebo,Kagiso,Tshepo,Mandla,Sibusiso,Katlego,Neo,Pule,Tumelo,Tendai,Tinashe,Farai,Tatenda,Chanda,Mulenga,Bwalya,Johan,Pieter,Riaan,Zanele,Nomsa,Lerato,Thandi,Palesa,Naledi,Refilwe,Busisiwe,Rutendo,Chipo,Mutinta,Annelie,Ayanda,Nokuthula'),
    last: l('Dlamini,Nkosi,Khumalo,Mokoena,Ndlovu,Molefe,Mahlangu,Sithole,Moyo,Phiri,Banda,Mwansa,Botha,Naidoo'),
    nick: l('Vuvuzela Vibes,Diski Talk,Pap and Football,Kota FC,Makarapa,Laduma Club,Shibobo'), ball: l('Diski,Soccer,Football'), pages: l('{c} Fans,{c} Family,{c} Daily') },
  ao: { first: l('Edson,Hélder,Nelson,Mário,Adilson,Gelson,Osvaldo,Kiala,Domingos,Zeca,Manuel,António,Paulo,Celso,Dário,Nilton,Wilson,Ivan,Yuri,Délcio,Carla,Neusa,Teresa,Lurdes,Isabel,Kátia,Edna,Nádia,Cármen,Yolanda,Débora,Celeste'),
    last: l('Domingos,Neto,Miguel,Francisco,Cardoso,Tavares,Semedo,Machel,Chissano,Sitoe,Mateus,Van-Dúnem,Andrade'),
    nick: l('Musseque FC,Funge e Bola,Bancada Sul,Kuduro Ball,Candongueiro'), ball: l('Bola,Futebol,Golo'), pages: l('Tudo {c},Adeptos {c},{c} Notícias') },

  jp: { first: l('Haruki,Yuto,Sota,Ren,Takumi,Kenta,Daiki,Shota,Ryo,Kazuya,Naoki,Hiroshi,Kenji,Tatsuya,Yusuke,Daisuke,Kosuke,Shun,Tsubasa,Koji,Masato,Akira,Satoshi,Yui,Sakura,Aoi,Hina,Misaki,Ayaka,Yuka,Mai,Rina,Natsumi,Haruka,Mika,Emi,Kaori,Chihiro'),
    last: l('Sato,Suzuki,Takahashi,Watanabe,Ito,Yamamoto,Nakamura,Kobayashi,Kato,Yoshida,Yamada,Sasaki,Matsumoto,Inoue,Kimura,Hayashi'),
    nick: l('Goal Ura,Away Yusei,Stadium Gurume,Supo Life,Additional Time,Onigiri FC,Maido Soccer,J no Hibi'), ball: l('Soccer,Supo,Saka'), pages: l('{c} Supporters,{c} Info,{c} Fan Club') },
  kr: { first: l('Minjun,Jihoon,Seojun,Hyunwoo,Donghyun,Sungmin,Jaehyun,Taeyang,Junho,Kyungsoo,Woojin,Sangwoo,Youngho,Inho,Jinwoo,Seungho,Dohyun,Hajun,Jiwoo,Seoyeon,Minji,Hyejin,Yuna,Soyeon,Jieun,Eunji,Dahye,Sujin,Haeun,Chaewon,Bora,Nayeon'),
    last: l('Kim,Lee,Park,Choi,Jung,Kang,Cho,Yoon,Jang,Lim,Han,Shin,Kwon,Hwang'),
    nick: l('Chimaek FC,N Seok,Wonjeong Life,Jikgwan Report,Extra Time KR,Goal Dae'), ball: l('Chukgu,Soccer,Goal'), pages: l('{c} Fans,{c} Supporters,{c} News') },
  cn: { first: l('Wei,Jun,Lei,Hao,Bo,Chen,Peng,Tao,Yang,Ming,Kai,Jie,Feng,Zhiwei,Haoran,Yifan,Zihan,Bin,Dong,Kelvin,Jason,Eason,Xin,Ling,Yan,Jing,Mei,Xiaoyu,Yuting,Na,Lili,Jiayi,Siqi,Yuki,Vivian,Tingting'),
    last: l('Wang,Li,Zhang,Liu,Chen,Yang,Zhao,Huang,Zhou,He,Xu,Sun,Ma,Lin'),
    nick: l('Beitai Voice,Hotpot FC,Yejingchang,Zuqiu Ye,Shaokao Football,Kelai Sector'), ball: l('Zuqiu,Ball,Qiumi'), pages: l('{c} Fans,{c} Qiumi,{c} News') },
  vn: { first: l('Minh,Tuan,Hung,Duc,Nam,Long,Quang,Hieu,Dung,Khanh,Thanh,Son,Hoang,Phuc,Trung,Viet,Bao,Dat,Linh,Trang,Huong,Lan,Mai,Thao,Ngoc,Phuong,Ha,Yen,Nhung,My,Quynh,Anh'),
    last: l('Nguyen,Tran,Le,Pham,Hoang,Vu,Dang,Bui,Do,Ngo,Duong,Ly'),
    nick: l('Tra Da Bong Da,Khan Dai B,Bia Hoi FC,Pho va Bong Da,Viet Vi,Di Bao'), ball: l('BongDa,Ball,Goal'), pages: l('CDV {c},{c} Fans,{c} News') },
  th: { first: l('Somchai,Anan,Kittisak,Nattapong,Wichai,Prasert,Thanawat,Pakorn,Chaiwat,Sakda,Arthit,Kritsada,Teerapat,Phuri,Boonmee,Ton,Golf,Bank,Aung,Sokha,Malee,Siriporn,Pim,Ploy,Nong,Kanya,Ratchanee,Fah,Mint,Nan,Supaporn,Dao'),
    last: l('Srisuk,Chaiyasit,Wongsakul,Suwannarat,Rattanakorn,Boonmee,Thongchai,Saetang,Phromma,Inthavong,Kaewmanee,Sombat'),
    nick: l('Som Tam FC,Ball Thai,Song Taew Away,Stadium Sabai,Goal Dueat'), ball: l('Ball,Thai,Goal'), pages: l('{c} Fans,{c} Fan Club,{c} News') },
  id: { first: l('Budi,Andi,Rizky,Agus,Dimas,Bayu,Fajar,Hendra,Joko,Yoga,Arif,Eko,Wahyu,Iqbal,Rendy,Dedi,Aditya,Reza,Faiz,Amirul,Hafiz,Syafiq,Siti,Dewi,Putri,Ayu,Rina,Intan,Wulan,Fitri,Nadia,Lestari,Aisyah,Nurul,Farah,Mega'),
    last: l('Santoso,Wijaya,Saputra,Pratama,Hidayat,Nugroho,Setiawan,Kurniawan,Siregar,Nasution,Rahman,Ismail,Hakim'),
    nick: l('Tribun Timur,Nasi Goreng FC,Nobar Terus,Bola Malam,Warkop Bola,Offside Lagi'), ball: l('Bola,Goal,Bolamania'), pages: l('{c} Fans,Info {c},{c} Mania') },
  in: { first: l('Rahul,Arjun,Rohan,Amit,Vikram,Sandeep,Anirban,Sourav,Debjit,Subhash,Karthik,Naveen,Vishnu,Nikhil,Akash,Joel,Lallianzuala,Faizan,Imran,Bilal,Rakib,Tanvir,Kasun,Priya,Ananya,Sneha,Riya,Shreya,Pooja,Meera,Anjali,Divya,Nusrat,Farhana,Ayesha,Tashi'),
    last: l('Sharma,Das,Banerjee,Ghosh,Nair,Menon,Fernandes,Reddy,Patel,Chatterjee,Khan,Hossain,Perera,Gurung'),
    nick: l('Maidan Adda,Chai Aur Football,Kolkata Derby Day,East Stand,Samosa FC,Yellow Army Voice'), ball: l('Football,Footy,Goal'), pages: l('{c} Fans,{c} Army,{c} Daily') },
};

// Le pays du jeu (codes de sa table Country.bin) → la famille de noms. fr, it, es, en, de, pt, nl, tr, ru, el, da et be sont
// dans tribunePlan.js, avec les prénoms de toujours.
const NATIONS = {
  fr: 'FRA MCO LUX HTI NCL TAH', be: 'BEL', nl: 'NED SUR CUW ABW', it: 'ITA SMR', es: 'ESP AND', pt: 'POR', de: 'GER LIE', at: 'AUT', ch: 'SUI', en: 'ENG WAL GIB MLT', sc: 'SCO', ie: 'IRL NIR', da: 'DEN',
  us: 'USA GUM PRI VIR', ca: 'CAN', au: 'AUS NZL FJI PNG WSM ASM SLB TON VUT COK PLW', cb: 'JAM TTO BHS BRB BMU GRD ATG AIA BLZ CYM DMA GUY KNA LCA MSR TCA VCT VGB',
  br: 'BRA', ar: 'ARG URY PRY', mx: 'MEX', la: 'CHL COL PER ECU BOL VEN CRI HND PAN SLV GTM NIC DOM CUB PHL GNQ',
  tr: 'TUR', el: 'GRE CYP', ru: 'RUS BLR', ua: 'UKR', pl: 'POL', cz: 'CZE SVK', hu: 'HUN', ro: 'ROU MDA', bg: 'BUL MKD', yu: 'SRB CRO BIH MNE SVN', al: 'ALB KOS', bt: 'LTU LVA EST', ge: 'GEO ARM', tk: 'AZE KAZ UZB TKM KGZ TJK',
  se: 'SWE', no: 'NOR FRO', fi: 'FIN', is: 'ISL', il: 'ISR',
  ma: 'DZA MAR TUN LBY MRT', eg: 'EGY SDN', gulf: 'SAU ARE QAT KWT BHR OMN YEM JOR IRQ SYR LBN PSE', ir: 'IRN AFG',
  sn: 'SEN MLI GIN BFA NER GMB COM DJI', ci: 'CIV TGO BEN', cm: 'CMR COG COD GAB CAF TCD BDI RWA MDG', ng: 'NGA', gh: 'GHA LBR SLE', ea: 'KEN TZA UGA ETH ERI SOM SSD SYC MUS', sa: 'ZAF ZMB ZWE NAM BWA MWI LSO SWZ', ao: 'AGO MOZ CPV GNB STP TLS',
  jp: 'JPN', kr: 'KOR PRK', cn: 'CHN HKG MAC TPE SGP MNG', vn: 'VNM', th: 'THA LAO KHM MMR', id: 'IDN MYS BRN', in: 'IND BGD LKA NPL PAK MDV BTN',
};
const FAMILY_OF = new Map(Object.entries(NATIONS).flatMap(([k, codes]) => codes.split(' ').map((c) => [c, k])));
const familyOf = (code) => FAMILY_OF.get(code) || null;

// Les mots du foot et les pages de supporters des onze premières familles.
const BALL = {
  fr: ['Foot', 'LeFoot', 'Ballon'], be: ['Voetbal', 'Foot', 'Goal'], nl: ['Voetbal', 'Bal', 'Goal'], it: ['Calcio', 'Gol', 'Pallone'], es: ['Futbol', 'Gol', 'Balon'], pt: ['Bola', 'Futebol', 'Golo'], de: ['Fussball', 'Kick', 'Tor'],
  en: ['Footy', 'FC', 'Football'], tr: ['Futbol', 'Gol', 'Top'], ru: ['Futbol', 'Gol', 'Myach'], el: ['Bala', 'Goal', 'Podosfairo'], da: ['Fodbold', 'Bold', 'Goal'],
};
const PAGES = {
  fr: ['Actu {c}', 'Planète {c}', 'Infos {c}', '100% {c}'], be: ['{c} Fans', '{c} Nieuws', 'Actu {c}'], nl: ['{c} Fans', 'Alles over {c}', '{c} Nieuws'], it: ['Tutto {c}', 'Mondo {c}', 'Tifosi {c}'], es: ['Todo {c}', '{c} al Día', 'Afición {c}'],
  pt: ['Tudo {c}', 'Adeptos {c}', '{c} Notícias'], de: ['{c} Fans', 'Alles {c}', '{c} Fankurve'], en: ['{c} Fans', '{c} Daily', 'Everything {c}', 'The {c} Way'], tr: ['{c} Taraftar', '{c} Haber', '{c} Tribün'], ru: ['{c} Fans', 'Vse o {c}', '{c} Novosti'],
  el: ['{c} Fans', 'Ola gia {c}', '{c} Nea'], da: ['{c} Fans', 'Alt om {c}', '{c} Nyt'],
};
const ballOf = (k) => FAMILIES[k]?.ball || BALL[k] || BALL.en;
const pagesOf = (k) => FAMILIES[k]?.pages || PAGES[k] || PAGES.en;

// Les noms de famille qui vont avec un prénom, dans les pays où plusieurs origines se côtoient (« Harjit Singh », jamais
// « Harjit Tremblay ») : [prénoms, noms]. Un prénom hors de ces groupes prend un nom hors de ces groupes.
const g = (s) => s.split(' / ').map((x) => x.split(' : ').map(l));
const PAIRS = {
  us: g('Luis,Jose,Miguel,Diego,Carlos,Sofia,Maria : Garcia,Ramirez'),
  ca: g('Harjit,Gurpreet,Arjun,Simran,Priya : Singh,Dhillon / Wei,Mei : Chen,Wong / Mathieu,Étienne,Félix,Olivier,Xavier,Sébastien,Chloé,Camille,Gabrielle,Maude : Tremblay,Gagnon,Bouchard,Pelletier,Leblanc'),
  au: g('Nikos,Con,Dimitri : Papadakis / Marko,Luka : Kovacic / Minh : Nguyen / Tane,Wiremu,Hemi,Aroha : Te Aho / Tariq : Haddad'),
  at: g('Emir,Selma : Hadzic / Milos : Jovanovic'),
  ch: g('Arben,Driton,Vlora : Krasniqi / Loïc,Grégory,Bastien,Damien,Yannick,Céline,Mélanie,Aline : Favre,Rochat / Marco,Sandro,Dario,Luca,Chiara,Laura,Livia : Bianchi / Emre : Yılmaz'),
  se: g('Ali,Amir : Hosseini'), cz: g('Peter,Juraj,Marián,Matej,Katka,Nikola : Kováč,Horváth'), yu: g('Edin,Haris,Amar,Amra : Hadžić / Žiga,Rok,Jure : Zupan,Novak'), il: g('Samer,Ahmad : Khoury,Mansour'),
  ge: g('Armen,Hayk,Tigran,Gevorg,Narek,Aram,Ani,Lilit,Anahit,Mane : Petrosyan,Hakobyan,Sargsyan,Grigoryan,Harutyunyan'), bg: g('Goran,Bojan,Zoran : Trajkov'),
  ci: g('Kodjo,Komlan,Edem,Afi,Ama : Mensah,Agbeko,Zinsou / Drissa,Bakary,Aboubacar,Lassina,Moussa,Hamed,Mariam,Fatoumata : Koné,Ouattara,Bamba,Touré,Fofana,Dosso'), ng: g('Musa,Ibrahim,Sani,Aminu,Aisha,Zainab : Bello,Abubakar,Lawal'),
  ea: g('Dawit,Yonas,Abel,Selam : Tesfaye,Bekele / Otieno,Omondi,Ochieng,Achieng,Kamau,Mwangi,Wanjiku,Kiprono : Kariuki,Njoroge,Wafula,Kiptoo / Moses : Okello,Mugisha'),
  sa: g('Johan,Pieter,Riaan,Annelie : Botha / Tendai,Tinashe,Farai,Tatenda,Rutendo,Chipo : Moyo,Ndlovu / Chanda,Mulenga,Bwalya,Mutinta : Phiri,Banda,Mwansa'),
  in: g('Faizan,Imran,Bilal,Rakib,Tanvir,Nusrat,Farhana,Ayesha : Khan,Hossain / Kasun : Perera / Tashi,Lallianzuala : Gurung / Karthik,Naveen,Vishnu : Nair,Menon,Reddy / Anirban,Sourav,Debjit,Subhash : Das,Banerjee,Ghosh,Chatterjee'),
  id: g('Amirul,Hafiz,Syafiq,Aisyah,Nurul,Farah : Rahman,Ismail,Hakim'),
};
// Les langues où le nom de famille s'accorde : la première femme de la liste (elles suivent les hommes) et l'accord.
const FEMININE = {
  cz: ['Tereza', (n) => ({ Svoboda: 'Svobodová', Procházka: 'Procházková', Kučera: 'Kučerová', Veselý: 'Veselá', Pokorný: 'Pokorná', Marek: 'Marková', Fiala: 'Fialová', Sedláček: 'Sedláčková' }[n] || `${n}ová`)],
  pl: ['Ola', (n) => n.replace(/ski$/, 'ska')], bg: ['Maria', (n) => `${n}a`], ru: ['Anna', (n) => `${n}a`], tk: ['Aysel', (n) => (/ov$|ev$/.test(n) ? `${n}a` : n)],
  is: ['Guðrún', (n) => n.replace(/son$/, 'dóttir')], el: ['Maria', (n) => n.replace(/opoulos$/, 'opoulou').replace(/idis$/, 'idou').replace(/(chos|ros)$/, (m) => `${m.slice(0, -2)}ou`).replace(/([^o])s$/, '$1')],
};
// Le nom de famille d'un prénom. firsts, lasts : les listes de sa famille ; pick : le tirage. Les pays baltes signent d'un
// prénom seul (trois langues, trois accords).
function surnameOf(k, first, firsts, lasts, pick) {
  if (k === 'bt') return null;
  const groups = PAIRS[k] || [], mine = groups.find(([a]) => a.includes(first));
  const free = mine ? mine[1] : lasts.filter((x) => !groups.some(([, b]) => b.includes(x)));
  const last = pick(free.length ? free : lasts), [from, fem] = FEMININE[k] || [];
  return from && firsts.indexOf(first) >= firsts.indexOf(from) && firsts.indexOf(from) >= 0 ? fem(last) : last;
}

module.exports = { FAMILIES, NATIONS, familyOf, ballOf, pagesOf, surnameOf };
