import * as opentype from 'opentype.js';
import makerjs from 'makerjs';
import 'dotenv/config';

interface TextToSvgOptions {
  text: string;
  fontFamily: string;
  fontSize?: number;
  fontVariant?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: string;
  separateLetters?: boolean;
  kerning?: boolean;
}

interface SvgResult {
  svg: string;
  error?: string;
}

/**
 * Converts text to SVG using Google Fonts
 */
export async function textToSvg(options: TextToSvgOptions): Promise<SvgResult> {
  const {
    text,
    fontFamily,
    fontSize = 100,
    fontVariant = 'regular',
    fill = '#000000',
    stroke = 'none',
    strokeWidth = '0',
    separateLetters = true,
    kerning = true,
  } = options;

  try {
    const font = await loadGoogleFont(fontFamily, fontVariant);

    // ⚡ Use outline (not filled) paths from Maker.js
    const textModel = new makerjs.models.Text(font, text, fontSize, false, false, undefined, {
      kerning,
    });

    // ✅ Fix 1: Guard for possibly undefined .models
    if (separateLetters && textModel.models) {
      Object.keys(textModel.models).forEach((k, i) => {
        const model = textModel.models?.[k];
        if (model) {
          model.layer = `letter-${i}`; // ✅ backticks + type-safe check
        }
      });
    }

    // ⚡ Export SVG paths
    const svg = makerjs.exporter.toSVG(textModel, {
      fill,
      stroke,
      strokeWidth,
      fillRule: 'evenodd',
      useSvgPathOnly: true,
      svgAttrs: {
        xmlns: 'http://www.w3.org/2000/svg',
        'shape-rendering': 'geometricPrecision',
      },
    });

    // ✅ Fix 2: Use proper template literals
    const cleanSvg = svg
      .replace(/stroke="[^"]*"/g, `stroke="${stroke}"`)
      .replace(/fill-rule="[^"]*"/g, `fill-rule="nonzero"`)
      .replace(/fill="none"/g, `fill="${fill}"`);

    return { svg: cleanSvg };
  } catch (error: any) {
    return {
      svg: '',
      error: error.message || 'Failed to convert text to SVG',
    };
  }
}

/**
 * Loads a font from Google Fonts API
 */
export async function loadGoogleFont(
  family: string,
  variant: string = 'regular'
): Promise<opentype.Font> {
  const apiKey = process.env.GOOGLE_FONTS_API_KEY;
  if (!apiKey) {
    throw new Error('GOOGLE_FONTS_API_KEY not found in environment variables');
  }

  const response = await fetch(
    `https://www.googleapis.com/webfonts/v1/webfonts?key=${apiKey}`
  );

  const data = (await response.json()) as {
    items: Array<{
      family: string;
      files: Record<string, string>;
    }>;
  };

  const fontData = data.items.find(
    (item) => item.family.toLowerCase() === family.toLowerCase()
  );

  if (!fontData) throw new Error(`Font "${family}" not found in Google Fonts`);

  let fontUrl : any =
    fontData.files[variant] ||
    fontData.files['regular'] ||
    Object.values(fontData.files)[0];

  fontUrl = fontUrl.replace(/^http:/, 'https:');
  const fontResponse = await fetch(fontUrl);
  const arrayBuffer = await fontResponse.arrayBuffer();

  return opentype.parse(arrayBuffer);
}

/**
 * Example usage
 */
// async function example() {
//   const result = await textToSvg({
//     text: 'Hello World',
//     fontFamily: 'Roboto',
//     fontSize: 72,
//     fill: '#FF5733',
//     separateLetters: true,
//     kerning: true,
//   });

//   if (result.error) console.error('Error:', result.error);
//   else console.log(result.svg);
// }

// example();
