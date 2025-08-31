import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import SvgParser from '../svgparser-module.js';

// Get the current directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Validates an SVG file by parsing it and extracting shapes
 * @param {string} filePath - Path to the SVG file
 */
async function validateSvgFile(filePath) {
  try {
    console.log(`Validating SVG file: ${filePath}`);
    const svgContent = await fs.readFile(filePath, 'utf8');
    console.log(`File size: ${svgContent.length} bytes`);
    
    const parser = new SvgParser();
    parser.load(svgContent);
    const svg = parser.cleanInput();
    
    console.log(`SVG has ${svg.childNodes.length} child nodes`);
    
    // Check each node for valid shapes
    let validShapesFound = 0;
    
    for (let i = 0; i < svg.childNodes.length; i++) {
      const node = svg.childNodes[i];
      if (!node.tagName) {
        console.log(`Node ${i}: No tagName`);
        continue;
      }
      
      console.log(`Node ${i}: ${node.tagName}`);
      
      // Check for supported element types
      if (['path', 'polygon', 'polyline', 'rect', 'circle', 'ellipse'].includes(node.tagName.toLowerCase())) {
        try {
          const polygon = parser.polygonify(node);
          if (polygon && polygon.length > 0) {
            validShapesFound++;
            console.log(`✅ Valid shape found: ${node.tagName} with ${polygon.length} points`);
          } else {
            console.log(`❌ Invalid shape: ${node.tagName} (no points generated)`);
          }
        } catch (error) {
          console.error(`❌ Error processing ${node.tagName}:`, error);
        }
      } else {
        console.log(`⚠️ Unsupported element type: ${node.tagName}`);
      }
    }
    
    console.log(`\nValidation summary for ${path.basename(filePath)}:`);
    console.log(`Total nodes: ${svg.childNodes.length}`);
    console.log(`Valid shapes found: ${validShapesFound}`);
    
    if (validShapesFound === 0) {
      console.log('❌ No valid shapes found in this SVG file');
    } else {
      console.log('✅ SVG file contains valid shapes');
    }
    
    return validShapesFound > 0;
  } catch (error) {
    console.error(`Error validating SVG file:`, error);
    return false;
  }
}

// Run the validation if this script is executed directly
const filePath = process.argv[2];
if (filePath) {
  validateSvgFile(path.resolve(filePath))
    .then(isValid => {
      if (!isValid) {
        console.log('SVG validation failed');
        process.exit(1);
      }
    })
    .catch(error => {
      console.error('Error:', error);
      process.exit(1);
    });
} else {
  console.log('Usage: node validate-svg.js <path-to-svg-file>');
  process.exit(1);
}

export default validateSvgFile;
