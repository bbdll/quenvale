(function (root) {
  "use strict";

  var SAMPLE_NAME = "quenvale-catalogue.csv";

  var SAMPLE_CSV =
    "sku,name,category,unit_price,stock,supplier_code,reorder_phone,notes\n" +
    '00041,Brass hinge 40 mm,Hardware,4.80,126,SUP-0091,02125550148,Bin A3\n' +
    '00042,Oak dowel 8 mm,Hardware,1.15,840,SUP-0091,02125550148,"Sold in packs of 10, not singles"\n' +
    "00043,Linen tape 12 mm,Findings,2.40,310,SUP-0144,02125550190,\n" +
    '00044,Steel washer M6,Hardware,0.08,4200,SUP-0091,02125550148,"Zinc plated, 1.6 mm thick"\n' +
    "00045,Cotton twill 280 gsm,Cloth,18.50,42,SUP-0208,02125550211,Natural undyed\n" +
    '00046,Beeswax block 50 g,Finish,3.20,95,SUP-0172,02125550240,"Food-safe wrap grade"\n' +
    "00047,Maple offcut bundle,Wood,6.00,18,SUP-0110,02125550102,Mixed lengths under 400 mm\n" +
    '00048,Harness needle pack,Tools,5.75,64,SUP-0144,02125550190,"Sizes 2/0 to 4, 12 needles"\n' +
    "00049,Black iron nail 25 mm,Hardware,0.04,9800,SUP-0091,02125550148,\n" +
    '00050,Wool felt sheet 3 mm,Cloth,9.90,27,SUP-0208,02125550211,"Charcoal, 300 x 200 mm"\n' +
    "00051,Glassine envelope C6,Packing,0.12,1500,SUP-0221,02125550277,Acid free\n" +
    '00052,Hide glue pearls 250 g,Finish,7.40,33,SUP-0172,02125550240,"Keep dry. Bloom strength 250."\n' +
    "00053,Boxwood folder,Tools,14.00,11,SUP-0110,02125550102,\n" +
    '00054,Copper rivet 6 mm,Hardware,0.18,760,SUP-0091,02125550148,"Includes matching burrs"\n' +
    "00055,Unbleached calico,Cloth,7.25,58,SUP-0208,02125550211,Sold by the metre\n" +
    '00056,Paste paper sheet,Paper,1.80,140,SUP-0221,02125550277,"Hand painted, one of a kind"\n' +
    "00057,Bench hook,Tools,11.50,9,SUP-0110,02125550102,Beech with a cork face\n" +
    '00058,Linen thread 18/3,Findings,4.10,88,SUP-0144,02125550190,"Waxed, 50 m spool"\n' +
    "00059,Card divider A5,Packing,0.22,640,SUP-0221,02125550277,\n" +
    '00060,Shellac flake 100 g,Finish,8.60,21,SUP-0172,02125550240,"Lemon, dewaxed"\n' +
    "00061,Ash spindle blank,Wood,3.90,36,SUP-0110,02125550102,Kiln dried\n" +
    '00062,Sailmakers palm,Tools,16.80,7,SUP-0144,02125550190,"Right hand, medium"\n' +
    "00063,Bone folder mini,Tools,6.40,24,SUP-0144,02125550190,\n" +
    '00064,Kraft mailer 250 mm,Packing,0.35,880,SUP-0221,02125550277,"Peel seal, no print"\n' +
    "00065,Hemp cord 1 mm,Findings,3.55,70,SUP-0144,02125550190,Natural\n" +
    '00066,Pumice powder 200 g,Finish,2.95,40,SUP-0172,02125550240,"FFF grade"\n' +
    "00067,Walnut board 12 mm,Wood,22.00,6,SUP-0110,02125550102,One face sanded\n" +
    '00068,Cotton tape 20 mm,Findings,1.70,190,SUP-0208,02125550211,"Unbleached, herringbone"\n' +
    "00069,Blotting sheet,Paper,0.45,260,SUP-0221,02125550277,\n" +
    '00070,Diamond awl,Tools,19.20,5,SUP-0144,02125550190,"Hornbeam handle"\n' +
    "00071,Brass hinge 40 mm,Hardware,4.80,126,SUP-0091,02125550148,Bin A3\n" +
    "00072,  Oak dowel 8 mm  ,Hardware,1.15,12,SUP-0091,02125550148,Needs trim\n" +
    "00073,LINEN TAPE 12 MM,Findings,2.40,,SUP-0144,02125550190,Stock count missing\n" +
    '00074,Steel washer M6,Hardware,0.08,4200,SUP-0091,02125550148,"Zinc plated, 1.6 mm thick"\n' +
    "00075,Sample card blank,Paper,0.30,0,SUP-0221,02125550277,Out of stock\n" +
    '00076,Note with a line break,Paper,0.50,14,SUP-0221,02125550277,"First line\nSecond line of the same cell"\n' +
    '00077,Quote in a name,Paper,0.55,8,SUP-0221,02125550277,"Printer marked it ""proof"""\n' +
    "00078,Spare dowel 10 mm,Hardware,1.35,54,SUP-0091,02125550148,\n" +
    "00079,Undyed canvas,Cloth,12.40,19,SUP-0208,02125550211,Heavy 400 gsm\n" +
    "00080,Bench brush,Tools,8.10,16,SUP-0110,02125550102,Horsehair\n";

  root.QuenvaleSample = {
    name: SAMPLE_NAME,
    csv: SAMPLE_CSV,
  };
})(typeof window !== "undefined" ? window : globalThis);
