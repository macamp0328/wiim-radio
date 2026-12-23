"""Christmas songs that the words in badges.py do not find (issue #219). One song a line:

    title
    title | who; who

A title on its own is enough when it can only be the Christmas song. Where it is also an ordinary
song ("Joy to the World"), name who has to be playing it: it then counts only when all the words
of one of those names are in the artist or the album.

Spelling is forgiven (badges.song_key): capitals, accents, apostrophes, punctuation, "the", "a",
"and", "oh", anything in brackets, "feat." credits and a " - Remastered" tail.

NOT_SONGS, at the end, is the other way round: songs the words would count that are not Christmas
music. A wrong tree is worse than a missing one.

Standard library only.
"""

SONGS = """
# carols and hymns
O Come All Ye Faithful
O Come O Come Emmanuel
What Child Is This
We Three Kings
We Three Kings of Orient Are
Carol of the Bells
Carols of the Bells
O Tannenbaum
It Came Upon a Midnight Clear
Come Upon a Midnight Clear
O Little Town of Bethlehem
Beautiful Star of Bethlehem
Away in a Manger
The Holly and the Ivy
In the Bleak Midwinter
I Saw Three Ships
Angels We Have Heard on High
We Wish You a Merry Christmas
Coventry Carol
I Wonder as I Wander
I Wonder as I Wonder
Here We Come A-Caroling
Here We Come A Carolling
Children Go Where I Send Thee
Mary's Boy Child
No Room at the Inn
Noel Nouvelet
Noel Blanc
Joy to the World | nat king cole; bing crosby; sufjan stevens; mariah carey; andy williams; aretha franklin; whitney houston; wycliffe gordon; wycliff gordon
Go Tell It on the Mountain | mahalia jackson; colossus brass; blind boys; simon garfunkel; traditional
The First Snowfall | over the rhine; bing crosby

# songs
It's the Most Wonderful Time of the Year
The Most Wonderful Day of the Year
It's Beginning to Look a Lot Like Christmas
Little Saint Nick
Jolly Old St. Nicholas
Must Be Santa
Run Rudolph Run
Run Run Rudolph
Rockabilly Rudolph
Back Door Santa
Trap Santa
Santa Brings the Blues
Santa Lost His Way
Soul Shakin' Psychedelic Santa
Don't Shoot Me Santa
Mambo Santa Mambo
Fairytale of New York
How to Make Gravy
Mele Kalikimaka
A Marshmallow World
Baby, It's Cold Outside
The Man With the Bag
A Great Big Sled
Little Drum Machine Boy
Little Donkey | beverly sisters; gracie fields
Do You Hear What I Hear
A Holly and Ivy Calypso
Brazilian Sleigh Bells
Parade of the Wooden Soldiers
Light of the Stable
Careless Santa
Santa Lost a Ho
Santafly
Santa Is a Spy
Soul Santa
Dear Santa
I Like Santa
Wife Swappin Santa
At War With Santa
Merry Twist-mas
Baby in the Hay | fruit bats
Old Fashioned Holiday | andrean van kampen
Put a Bow on It (Holidays Are Hard)
My Girlfriend Is an Elf
You're a Mean One, Mr. Grinch
Ain't No Chimneys in the Projects
Los Chrismos
Arabesque Cookie
Dance of the Sugar Plum Fairy
I've Got My Love to Keep Me Warm | billie holiday; ella fitzgerald; kay starr; dean martin

# found by reading the season's plays (issue #249): a title that is only ever Christmas music
Carol of the Kings
E la don don / Riu, riu, chiu
Riu Riu Chiu
Gaudete Christus Est Natus
O Magnum Mysterium
Hodie Christus Natus Est
Puer Natus Est Nobis
In Dulci Jubilo
Lo, How a Rose E'er Blooming
Noel Etranger
Noel Allemande
Nowel, Nowel
Noels pour les instruments, H. 531: No. 2, Laissez paitre vos betes
Cantata BWV 63 "Christen, atzet diesen Tag": Christen, atzet diesen Tag
Cantata BWV 63 "Christen, atzet diesen Tag": Hochster, schau in Gnaden an
Suite of Carols
Suite of Carols for String Orchestra
Candlelight Carol
The Star Carol
There Is No Rose
Ding Dong Merrily on High
Lully Lulla, Thou Little Tiny Child
Fum, Fum, Fum
O du Froeliche
O Helga Natt
Mary Had a Baby
Oh Mary What You Gonna Call Your Pretty Little Baby
Behold the Star
Sweet Little Jesus Boy
Jesus, Oh What a Wonderful Child
Jesus Christ the Apple Tree
The Seven Joys of Mary
The Child With the Star on His Head
The Rebel Jesus
Mary, Did You Know
Caroling Caroling
Bright Bright the Holly Berries
Up on the Housetop
Old Toy Trains
The Christians and the Pagans
Count Your Blessings Instead of Sheep
We Wish You the Merriest
The Chipmunk Song
Dance of the Sugar Plum Fairies
Peanut Brittle Brigade
Rudolph Got Drunk Last Night
It Feels Like Christams
loonie chirstmas
Bipartisanta
Sock It to Me Santa
Santa & the Satellite
This Year's Santa
Santa Bring My Baby Back to Me
Santa God
Santa Got Jacked
Santa Ate a Gummy
Santa Jenny 867-5309
Hey Skinny Santa
Rock and Roll Santa
shakana santa shake it
St. Nick's Lament
Steve Martin's Holiday Wish
I Am an Elf
Oi to the World

# found the same way: a title that needs the artist or the album
Gaudette | erasure
This Little Babe | britten
Die Natali | samuel barber
The Volga Vouty | duke ellington
Toot Toot Tootie Toot | duke ellington
Walkin' Around in Women's Underwear | bob rivers
Monster's Holiday | bobby pickett
Breath of Heaven (Mary's Song) | boney james
Comfort Ye My People | vanessa bell armstrong
Felicitaciones | conjunto tipico ladi
My Little Drum | cyrus chestnut
Wintertime | chris bierden
Danse of the Floreadors (Waltz of the Flowers | duke ellington
Sugar Rum Cherry | duke ellington
The Season's Upon Us | dropkick murphys
All the Gifts I Need | jd mcpherson
Claus vs. Claus | jd mcpherson
Home Alone: Holiday Flight | john williams
Grateful | lucy kalantari
Egg Nog | luna; ramsey lewis
Baby Jesus | matthew sweet
Holiday Joint | mayyadda
It Snowed | meaghan smith
If We Make It Through December | merle haggard
A Child Is Born | michael feinstein; kenny burrell
Snow Angels | old 97s
Auld Lang Syne | pink martini
Last Call for Peace | rotary connection
Light | sarah morris
This Time of the Year | brook benton
Everything Is Magical | new standards
Snow Days | new standards
Mrs. Claus | new standards
Star of Wonder | tori amos
Cindy Lou's Wish | tyler the creator
Hot Chocolate | tyler the creator
Silver and Gold | vanessa williams
Every Snowflake Is Different | yo gabba gabba

# ordinary titles that need the artist or the album
River | joni mitchell; angus stone; sarah mclachlan
2000 Miles | pretenders; kt tunstall; k t tunstall; coldplay; mark kozelek; new standards
Pretty Paper | willie nelson; roy orbison
Purple Snowflakes | marvin gaye; leon bridges; say she she; tele novella
The Fat Man's Comin' | david byrne
Twinkle Twinkle Little Me | stevie wonder; samara joy
Last Month of the Year | staple singers
Like a Snowman | tracey thorn
Skating | vince guaraldi; andrew bird
Linus and Lucy | vince guaraldi; moe
My Favorite Things | supremes; tony bennett; new standards
25th December | everything but the girl
Bring the Torch | tingstad
Everyday Will Be Like a Holiday | william bell; parlor greens
Good Morning Blues | ella fitzgerald; dee dee ford
Shortest Day of the Year | superchunk
Socks | jd mcpherson
December | earth wind fire; robert glasper
"""

# Songs the words count that are not Christmas music: "title | who", always with who.
NOT_SONGS = """
All My Christmases Came at Once | bee gees
Monster Mash | pickett
"""

# Albums with Christmas in the name that are not Christmas albums.
NOT_ALBUMS = ("christmas and the beads of sweat",)
