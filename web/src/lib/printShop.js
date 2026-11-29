// Lets a visitor order the thing they made as a real print.
//
// The prints are made by Zazzle. A product there can be a template: one of its images is
// replaced by the picture that a link to the product names. So the picture is stored where
// Zazzle can read it, and the visitor is sent to the product with the address of the
// picture in the link. Zazzle prints it, takes the payment and ships it.
//
// Which product a format is printed as is said by the format itself: `print` in pages.js,
// {product, image} with the product's number and the name the image has in its template.

// Stores a picture and tells its address. It answers this site and no other.
const UPLOAD_URL = 'https://edi6jgnosf.execute-api.us-west-2.amazonaws.com/Stage/put_image';
// Tells Zazzle who has sent the customer
const ASSOCIATE = '238058511445368984';
// The store takes a few megabytes at most, so the picture travels as a JPEG. At the first
// of these qualities the eye cannot tell it from the PNG; a page of many thousand small
// words is still too large then, and takes the next one.
const QUALITIES = [0.95, 0.9, 0.85, 0.8, 0.72];
const LETTERS_AT_MOST = 3600000;
// The address of a stored picture works for 24 minutes
export const LINK_LASTS_MS = 20 * 60 * 1000;

/** Resolves to the address of the page where the picture on `canvas` can be ordered as `print` */
export async function printLink(print, canvas) {
  const form = new FormData();
  form.append('image', pictureOf(canvas));
  const response = await fetch(UPLOAD_URL, { method: 'POST', body: form });
  if (!response.ok) throw new Error('Could not store the picture: ' + response.status);
  const answer = await response.json();
  if (!answer || !answer.success || !answer.data || !answer.data.link) throw new Error('Could not store the picture');
  const picture = encodeURIComponent(answer.data.link);
  return `https://www.zazzle.com/api/create/at-${ASSOCIATE}?rf=${ASSOCIATE}&ax=Linkover&pd=${print.product}` +
    `&ed=true&tc=&ic=&t_${print.image}_iid=${picture}`;
}

// The picture as the letters of a JPEG, small enough for the store
function pictureOf(canvas) {
  let source = canvas;
  for (;;) {
    for (const quality of QUALITIES) {
      const letters = source.toDataURL('image/jpeg', quality).replace(/^data:image\/jpeg;base64,/, '');
      if (letters.length <= LETTERS_AT_MOST) return letters;
    }
    // Still too large at the lowest quality: fewer pixels
    const smaller = document.createElement('canvas');
    smaller.width = Math.round(source.width * 0.85);
    smaller.height = Math.round(source.height * 0.85);
    smaller.getContext('2d').drawImage(source, 0, 0, smaller.width, smaller.height);
    source = smaller;
  }
}
