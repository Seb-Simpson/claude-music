/**
 * Words an invented language must not accidentally produce. All entries are lowercase ASCII; we
 * compare against forms with diacritics stripped (see `plain` in phonology.ts).
 *
 *  - ENGLISH: common short English words. A root that reads as English ("mole", "tuna") breaks
 *    the illusion and can mislead ("pato" is fine, "pole" is not).
 *  - OFFENSIVE: fragments rejected anywhere inside a word or a root+affix combination.
 *  - OFFENSIVE_WORDS: milder words rejected only as a whole form (too short to ban as fragments).
 *  - REAL_LANGUAGES: names of real (and well-known constructed) languages, which a generated
 *    language name must not equal or closely resemble.
 */

const words = (s: string) => s.trim().split(/\s+/);

export const ENGLISH: ReadonlySet<string> = new Set(
  words(`
a i o an am as at be by do go he hi if in is it me my no of oh ok on or so to up us we ya yo ye
ad ah aw ax ba bi bo da de di du ed eh el em en er ex fa ha ho id la li lo ma mi mo mu na ne nu
ox pa pi po re ta ti um un wo
ace act add age ago aid aim air ale all and ant any ape apt arc are ark arm art ash ask ate awe axe
bad bag ban bar bat bay bed bee beg bet bid big bin bit boa bog boo bow box boy bud bug bun bus but
buy bye cab can cap car cat cod cog con cop cot cow coy cry cub cue cup cut dab dad dam day den dew
did die dig dim din dip doe dog don dot dry dub due dug dye ear eat ebb egg ego elf elk elm emu end
era eve eye fan far fat fed fee few fig fin fir fit fix flu fly foe fog fop for fox fry fun fur gag
gap gas gel gem get gig gin god got gum gun gut guy gym had ham has hat hay hem hen her hew hey hid
him hip his hit hog hop hot how hue hug hum hut ice icy ill imp ink inn ion its ivy jab jag jam jar
jaw jet jig job jog jot joy jug keg ken key kid kin kit lab lad lag lap law lay led leg let lid lie
lip lit log lot low mad man map mat may men met mix mob mom mop mud mug mum nab nag nap net new nib
nil nip nod nor not now nun nut oak oar oat odd ode off oil old one opt orb ore our out owe owl own
pad pal pan par pat paw pay pea peg pen pet pie pig pin pit ply pod pop pot pro pry pub pun pup put
rag ram ran rap rat raw ray red rib rid rig rim rip rob rod roe rot row rub rug rum run rut rye sad
sag sap sat saw say sea see set sew shy sin sip sir sit six ski sky sly sob sod son sow soy spa spy
sub sue sum sun sup tab tag tan tap tar tea ten the tie tin tip toe tom ton too top tot tow toy try
tub tug two urn use van vat vet vie vow wag war was wax way web wed wet who why wig win wit woe wok
won woo wow yak yam yap yaw yen yes yet yew you zap zen zip zoo
able also area army aunt away baby back bake bald ball band bank bare bark barn base bath bead beam
bean bear beat been beer bell belt bend best bike bile bill bind bird bite blue boat body boil bold
bone book boot bore born boss both bowl bull bump burn bury bush busy cafe cake calf call calm came
camp cane cape card care cart case cash cave cell chef chin city clay clip club coal coat code coil
coin cola cold come cone cook cool cope copy cord core corn cost cove crab crew crop cube cure curl
cute dame damp dare dark data date dawn days dead deaf deal dear deck deep deer demo dent desk dial
dice died diet dime dine dirt dish dive dock does dole doll dome done doom door dose dove down doze
drag draw drop drum dual duck duel duke dull dune dusk dust duty each earl earn ease east easy echo
edge else even ever evil exam face fact fade fail fair fake fall fame farm fast fate fear feed feel
feet fell felt file fill film find fine fire firm fish fist five flag flat flaw flea fled flew flip
flow foam fold folk food fool foot fork form fort four free frog from fuel full fume fund fuse gain
gala gale game gang gate gave gaze gear gene gift girl give glad glow glue goal goat gold golf gone
good gown grab gray grew grim grin grip grow gulf guru hail hair half hall halo halt hand hang hard
harm hate have hawk head heal heap hear heat heel held hell helm help herb herd here hero hide high
hike hill hint hire hold hole holy home hood hook hope horn hose host hour huge hull hunt hurt hush
idea idle inch iron item jail jade jazz joke jump jury just keen keep kept kick kill kind king kiss
kite knee knew knit knot know lace lack lady laid lake lamb lame lamp land lane last late lava lawn
lazy lead leaf leak lean leap left lend lens less liar lice lick life lift like lily limb lime limp
line link lion list live load loaf loan lock loft logo lone long look loop lord lose loss lost loud
love luck lump lung lure lush made mail main make male mall malt mama mane many mare mark mask mass
mast mate math maze meal mean meat meek meet melt memo menu mere mesh mess mice mild mile milk mill
mime mind mine mint miss mist moan moat mode mold mole monk mood moon more moss most moth move much
mule must mute nail name navy near neat neck need nest news next nice nine node none noon norm nose
note noun nude oath obey odor once only onto open oval oven over pace pack page paid pail pain pair
pale palm pane papa park part pass past path peak pear peel pine pink pipe pity plan play plot plug
plum poem poet pole poll polo pond pony pool poor pope pore pork port pose post pour pray prey pull
pump pure push race rack raft rage raid rail rain rake ramp rang rank rare rash rate read real rear
reed reef rely rent rest rice rich ride ring riot ripe rise risk road roar robe rock rode role roll
roof room root rope rose rude ruin rule rush rust safe saga sage said sail sake sale salt same sand
sane sang sank save seal seat seed seek seem seen self sell send sent shed ship shoe shop shot show
shut sick side sigh sign silk sing sink site size skin slam sled slid slim slip slot slow snap snow
soap soar sock soda sofa soft soil sold sole solo some song soon sore sort soul soup sour spin spot
star stay stem step stew stir stop such suit sumo sung sure swan swim tail take tale talk tall tame
tank tape task taxi team tear tell tend tent term test than that them then they thin this tide tidy
tile till time tiny tire toad toga told toll tomb tone took tool tore torn toss tour town trap tray
tree trim trip tube tuna tune turn twin type ugly unit upon urge used user vain vale vane vary vase
vast veil vein verb very vest veto vice view vile vine visa void vote wade wage wail wait wake walk
wall wand want ward warm warn wary wash wave weak wear weed week well went were west what when whip
wide wife wild will wind wine wing wipe wire wise wish with woke wolf womb wood wool word wore work
worm worn wrap yard yarn year yell yoga yoke your zero zinc zone zoom
alpha amino anime aroma banana bingo bonus cabin camel camera canal canoe cargo cello cobra comma
coral credo delta demon diner disco diva drama early elite gamma hello hippo hotel human humor
kappa karma koala lemon level liner llama local logic lotus lunar macho mafia mango mania manor
maple medal melon metal meter minor model motel motor nacho ninja noble novel oasis omega opera
pagan panda panel pasta patio petal piano pilot pizza polar polka potato radar radio rodeo robot
rumba ruler safari salad salami salon salsa samba satin sauna siren sitar solar sonar sumac sushi
taco talon tango tempo tenor tiger timer titan token tomato total totem tulip tutor ultra vanilla
venom video villa vinyl viper visor vocal vodka wafer water zebra
`),
);

/** Rejected as fragments anywhere inside a form. */
export const OFFENSIVE: readonly string[] = words(`
fuck fuk shit cunt cock dick piss slut whore fag nigg niga nigr nazi rape porn wank twat kike spic
chink dyke bitch pussy dildo penis vagin anus semen sperm turd hitler jizz clit tits boob
`);

/** Rejected only as a whole form (short words that would otherwise ban innocent fragments). */
export const OFFENSIVE_WORDS: ReadonlySet<string> = new Set(
  words(`
ass arse cum sex tit titi poo poop pee wee butt puke coon gook jap paki crap damn hell die dead kill
hate anal homo pimp perv slag smut thug gay pus puss nob knob
`),
);

/** Names of real languages (and famous constructed ones). Generated names must not resemble them. */
export const REAL_LANGUAGES: readonly string[] = words(`
english scots welsh irish gaelic manx cornish breton erse french occitan catalan spanish basque
galician portuguese italian latin sardinian corsican friulian ladin romansh romanian aromanian
german dutch frisian flemish danish swedish norse norwegian icelandic faroese gothic yiddish
afrikaans polish czech slovak sorbian russian ukrainian belarusian rusyn bulgarian macedonian
serbian croatian bosnian slovene slovenian lithuanian latvian prussian albanian greek armenian
georgian svan laz abkhaz adyghe kabardian chechen ingush avar lezgian lak dargwa hungarian magyar
finnish estonian votic vepsian livonian karelian sami saami udmurt komi mari erzya moksha khanty
mansi nenets enets ket turkish tatar bashkir chuvash kazakh kyrgyz uzbek uyghur turkmen azeri
azerbaijani yakut sakha tuvan mongolian buryat kalmyk evenki manchu nivkh ainu korean japanese
chinese mandarin cantonese hakka hokkien wu min gan xiang tibetan burmese karen lao thai khmer mon
vietnamese hmong mien zhuang shan ahom naga bodo garo khasi santali mundari sora telugu tamil
kannada malayalam tulu gondi brahui sinhala sinhalese dhivehi hindi urdu marathi gujarati bengali
bangla punjabi sindhi nepali oriya odia assamese kashmiri pashto dari tajik farsi persian kurdish
ossetian balochi arabic hebrew aramaic syriac maltese coptic berber tamazight kabyle tuareg amharic
tigrinya tigre oromo somali afar saho beja nubian hausa yoruba igbo ibo efik ibibio tiv nupe edo
fulani fula fulfulde wolof mandinka bambara dyula mossi dagbani akan twi fante ewe fon kanuri
songhay sango lingala kikongo kongo luba shona ndebele sotho tswana venda tsonga swati zulu xhosa
chewa nyanja bemba tonga kinyarwanda kirundi ganda luganda kikuyu kamba luo dinka nuer maasai
swahili kiswahili malagasy hadza sandawe nama khoekhoe malay indonesian javanese sundanese balinese
madurese acehnese bugis tagalog filipino cebuano ilocano tetum maori hawaiian samoan tongan fijian
tahitian rapanui niuean tokelauan tuvaluan chamorro palauan yapese bislama tok pisin warlpiri
arrernte yolngu dyirbal pitjantjatjara tiwi noongar wiradjuri inuit inuktitut yupik aleut cree
ojibwe ojibwa hopi navajo navaho lakota dakota cherokee mohawk oneida seneca cayuga huron choctaw
creek zuni tewa ute comanche pima yaqui nahuatl aztec maya mayan mam ixil kiche quiche quechua
aymara guarani tupi mapuche yaghan etruscan hittite luwian lydian lycian sumerian akkadian elamite
hurrian urartian ugaritic phoenician punic oscan umbrian faliscan venetic gaulish pictish iberian
tocharian sogdian avestan sanskrit pali prakrit esperanto ido volapuk klingon quenya sindarin
dothraki valyrian navi lojban toki pona interlingua novial elvish ithkuil
`);
