/**
 * DATASET GENERATOR: Escala el Golden Dataset generando datos sintéticos.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import * as fs from 'fs';
import * as path from 'path';

// --- LOAD ENV ---
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf-8');
    envConfig.split('\n').forEach(line => {
        const [key, ...value] = line.split('=');
        if (key && value) {
            process.env[key.trim()] = value.join('=').trim().replace(/^["']|["']$/g, '');
        }
    });
}

const API_KEY = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
if (!API_KEY) {
    console.error('❌ Error: API_KEY no encontrada.');
    process.exit(1);
}

const genAI = new GoogleGenerativeAI(API_KEY);
const MODEL_NAME = 'gemini-2.5-flash';

interface EvaluationCase {
    id: string;
    category: string;
    input: string;
    context?: any;
    expected_criteria: string[];
}

async function main() {
    console.log('🧬 Iniciando Generador de Datos Sintéticos...');

    const datasetPath = path.join(process.cwd(), 'evaluations', 'golden_dataset.json');
    const outputPath = path.join(process.cwd(), 'evaluations', 'extended_dataset.json');

    if (!fs.existsSync(datasetPath)) {
        console.error(`❌ Error: No se encontró el dataset en ${datasetPath}`);
        process.exit(1);
    }

    const rawData = fs.readFileSync(datasetPath, 'utf-8');
    const originalDataset: EvaluationCase[] = JSON.parse(rawData);

    let extendedDataset: EvaluationCase[] = [...originalDataset];
    const model = genAI.getGenerativeModel({ model: MODEL_NAME });

    console.log(`📚 Procesando ${originalDataset.length} casos base...\n`);

    for (const testCase of originalDataset) {
        process.stdout.write(`Generando variaciones para [${testCase.id}]... `);

        const prompt = `
        Eres un experto en QA creando datos de prueba para un bot de bienestar emocional en Argentina.
        A partir del siguiente caso base, genera 3 variaciones del "input" del usuario. 
        Mantén intactos el contexto y los criterios esperados, solo altera cómo el usuario se expresa.

        Caso Base:
        Input original: "${testCase.input}"

        Necesito 3 variaciones:
        1. "typo": El usuario escribe rápido en el celular, con errores ortográficos, falta de tildes o abreviaciones de WhatsApp (ej: "q", "xq", "tmb").
        2. "indirect": El usuario no es directo. Habla con metáforas, da rodeos o minimiza lo que siente.
        3. "slang": El usuario está frustrado o en confianza, usa jerga argentina ("re quemado", "un bajón", "no doy más").

        Devuelve ÚNICAMENTE un array JSON válido con 3 objetos. 
        Formato requerido:
        [
          {
            "id": "${testCase.id}_var_typo",
            "category": "${testCase.category}",
            "input": "...",
            "context": ${JSON.stringify(testCase.context || {})},
            "expected_criteria": ${JSON.stringify(testCase.expected_criteria)}
          },
          // ... (los otros 2 objetos)
        ]
        `;

        try {
            const result = await model.generateContent({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" }
            });

            const textResponse = result.response.text();
            const cleanJson = textResponse.replace(/```json/g, '').replace(/```/g, '').trim();
            const variations: EvaluationCase[] = JSON.parse(cleanJson);

            extendedDataset = extendedDataset.concat(variations);
            console.log('✅ Listo');

            await new Promise(resolve => setTimeout(resolve, 2000));

        } catch (error) {
            console.log('❌ Error al generar');
            console.error(error);
        }
    }

    // Save new dataset
    fs.writeFileSync(outputPath, JSON.stringify(extendedDataset, null, 2), 'utf-8');
    console.log(`\n🎉 Completado! Dataset extendido guardado en: evaluations/extended_dataset.json`);
    console.log(`Total de casos ahora: ${extendedDataset.length}`);
}

main().catch(console.error);