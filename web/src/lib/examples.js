// Starting points for a visitor's own cloud: a text, the shape it fills, the look it has
// and, for some, the typeface it is written in.
// The texts are either old enough to belong to everyone or were written for this page.

export const examples = [
  {
    id: 'love', name: 'Love poem', shape: 'heart', look: 'rose', face: 'serif',
    // Elizabeth Barrett Browning, Sonnets from the Portuguese, 43 (1850)
    text: `How do I love thee? Let me count the ways.
I love thee to the depth and breadth and height
My soul can reach, when feeling out of sight
For the ends of being and ideal grace.
I love thee to the level of every day's
Most quiet need, by sun and candle-light.
I love thee freely, as men strive for right;
I love thee purely, as they turn from praise.
I love thee with the passion put to use
In my old griefs, and with my childhood's faith.
I love thee with a love I seemed to lose
With my lost saints. I love thee with the breath,
Smiles, tears, of all my life; and, if God choose,
I shall but love thee better after death.`
  },
  {
    id: 'birthday', name: 'Birthday', shape: 'letters', letters: '30', look: 'syntax', face: 'round',
    text: `Happy birthday, Anna!
Thirty years of Anna: thirty years of laughing too loud, of dancing in the kitchen, of road trips and burnt toast and long talks past midnight.
Happy thirty to the friend who brings cake, the sister who brings trouble, the Anna who brings everyone together.
More cake, more dancing, more road trips, more laughing.
Happy birthday, dear Anna. Here is to thirty more years.
Cheers, Anna!`
  },
  {
    id: 'mom', name: 'For Mom', shape: 'bubble', look: 'riso', face: 'hand',
    text: `Thank you, Mom.
Thank you for the pancakes on Sunday mornings and the songs in the car.
Thank you for the scraped knees you kissed, the homework you checked, the stories you read twice.
Mom, you taught us to be kind, to be brave, to call home.
Home is wherever you are, Mom.
Thank you for every Sunday, every story, every song.
We love you, Mom.
Love, always, your kids.`
  },
  {
    id: 'vows', name: 'Vows', shape: 'letters', letters: '&', look: 'gold', face: 'serif',
    text: `I promise to love you on the easy days and on the hard days.
I promise to laugh with you, to listen to you, to grow with you.
I promise to hold your hand in the dark and to dance with you in the kitchen.
I choose you today, I choose you tomorrow, I choose you always.
With this ring I promise you my hand, my heart, my home.
Today, tomorrow, always: I love you.`
  },
  {
    id: 'christmas', name: 'Christmas', shape: 'tree', look: 'holly',
    // Clement Clarke Moore, A Visit from St. Nicholas (1823)
    text: `'Twas the night before Christmas, when all through the house
Not a creature was stirring, not even a mouse;
The stockings were hung by the chimney with care,
In hopes that St. Nicholas soon would be there;

The children were nestled all snug in their beds,
While visions of sugar-plums danced in their heads;
And mamma in her 'kerchief, and I in my cap,
Had just settled our brains for a long winter's nap,

When out on the lawn there arose such a clatter,
I sprang from the bed to see what was the matter.
Away to the window I flew like a flash,
Tore open the shutters and threw up the sash.

The moon on the breast of the new-fallen snow
Gave the lustre of mid-day to objects below,
When, what to my wondering eyes should appear,
But a miniature sleigh, and eight tiny reindeer,

With a little old driver, so lively and quick,
I knew in a moment it must be St. Nick.
More rapid than eagles his coursers they came,
And he whistled, and shouted, and called them by name;

"Now, Dasher! now, Dancer! now, Prancer and Vixen!
On, Comet! on, Cupid! on, Donder and Blitzen!
To the top of the porch! to the top of the wall!
Now dash away! dash away! dash away all!"

As dry leaves that before the wild hurricane fly,
When they meet with an obstacle, mount to the sky;
So up to the house-top the coursers they flew,
With the sleigh full of toys, and St. Nicholas too.

And then, in a twinkling, I heard on the roof
The prancing and pawing of each little hoof.
As I drew in my head, and was turning around,
Down the chimney St. Nicholas came with a bound.

He was dressed all in fur, from his head to his foot,
And his clothes were all tarnished with ashes and soot;
A bundle of toys he had flung on his back,
And he looked like a pedler just opening his pack.

His eyes, how they twinkled! his dimples how merry!
His cheeks were like roses, his nose like a cherry!
His droll little mouth was drawn up like a bow,
And the beard of his chin was as white as the snow;

The stump of a pipe he held tight in his teeth,
And the smoke it encircled his head like a wreath;
He had a broad face and a little round belly,
That shook when he laughed, like a bowlful of jelly.

He was chubby and plump, a right jolly old elf,
And I laughed when I saw him, in spite of myself;
A wink of his eye and a twist of his head,
Soon gave me to know I had nothing to dread;

He spoke not a word, but went straight to his work,
And filled all the stockings; then turned with a jerk,
And laying his finger aside of his nose,
And giving a nod, up the chimney he rose;

He sprang to his sleigh, to his team gave a whistle,
And away they all flew like the down of a thistle.
But I heard him exclaim, ere he drove out of sight,
"Happy Christmas to all, and to all a good-night."`
  },
  {
    id: 'speech', name: 'Speech', shape: 'star', look: 'blueprint', face: 'poster',
    // Abraham Lincoln, the Gettysburg Address (1863)
    text: `Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.

Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure. We are met on a great battle-field of that war. We have come to dedicate a portion of that field, as a final resting place for those who here gave their lives that that nation might live. It is altogether fitting and proper that we should do this.

But, in a larger sense, we can not dedicate, we can not consecrate, we can not hallow this ground. The brave men, living and dead, who struggled here, have consecrated it, far above our poor power to add or detract. The world will little note, nor long remember what we say here, but it can never forget what they did here. It is for us the living, rather, to be dedicated here to the unfinished work which they who fought here have thus far so nobly advanced. It is rather for us to be here dedicated to the great task remaining before us: that from these honored dead we take increased devotion to that cause for which they gave the last full measure of devotion; that we here highly resolve that these dead shall not have died in vain; that this nation, under God, shall have a new birth of freedom; and that government of the people, by the people, for the people, shall not perish from the earth.`
  }
];

export function findExample(id) {
  return examples.find((example) => example.id === id);
}
