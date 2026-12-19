import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { ReportsAiService } from './reports-ai.service.js';
import { QbeNlpService } from '../CU32-gestionar-reportes-qbe/qbe-nlp.service.js';

describe('CU33 - ReportsAiService (IA con Groq / Gemini y Fallback)', () => {
  let service: ReportsAiService;
  let configService: ConfigService;
  let nlpService: QbeNlpService;

  beforeEach(() => {
    configService = new ConfigService();
    nlpService = new QbeNlpService();
    const mockQbe = {
      executeQuery: vi.fn().mockResolvedValue({
        entityName: 'Inventario por Sucursal',
        totalCount: 0,
        columns: [],
        rows: [],
        summary: {},
      }),
    };
    service = new ReportsAiService(configService, nlpService, mockQbe as any, {} as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('debe generar un análisis de reporte estructurado correctamente', async () => {
    const analysis = await service.generateReportAnalysis({
      entity: 'venta',
      totalRows: 3,
      rows: [
        { id_venta: 1, total: 250, sucursal: 'Sucursal Central' },
        { id_venta: 2, total: 450, sucursal: 'Sucursal Norte' },
        { id_venta: 3, total: 300, sucursal: 'Sucursal Central' },
      ],
      userPrompt: 'Ventas de esta semana',
    });

    expect(analysis).toBeDefined();
    expect(analysis.executiveSummary).toBeTruthy();
    expect(Array.isArray(analysis.keyInsights)).toBe(true);
    expect(analysis.keyInsights.length).toBeGreaterThan(0);
    expect(Array.isArray(analysis.alerts)).toBe(true);
    expect(Array.isArray(analysis.recommendations)).toBe(true);
    expect(['gemini-3.5-flash', 'local-heuristic']).toContain(analysis.engine);
  });

  it('debe interpretar una consulta en lenguaje natural con fallback a QbeNlpService', async () => {
    const result = await service.interpretNaturalQuery('Ventas de vestidos por sucursal');
    expect(result).toBeDefined();
    expect(result.suggestedPayload).toBeDefined();
    expect(result.suggestedPayload.entity).toBeTruthy();
    expect(result.suggestedPayload.fields.length).toBeGreaterThan(0);
  });

  it('debe procesar una consulta de chat conversacional', async () => {
    const res = await service.processChat({
      message: 'Cuál es el estado de las existencias en almacén?',
    });

    expect(res).toBeDefined();
    expect(res.reply).toBeTruthy();
    expect(['gemini-3.5-flash', 'local-heuristic']).toContain(res.engine);
  });

  it('debe pedir aclaración cuando la consulta de mejores productos es ambigua', async () => {
    const res = await service.processChat({
      message: 'Muéstrame los mejores productos',
    });

    expect(res.needsClarification).toBe(true);
    expect(res.clarificationQuestion).toMatch(/ingresos/i);
    expect(res.clarificationQuestion).toMatch(/unidades/i);
    expect(res.engine).toBe('validation-clarification');
  });

  it('debe usar Groq como proveedor primario y limpiar bloques <think>', async () => {
    const groqConfig = new ConfigService({
      GROQ_API_KEY: 'test-groq-key',
      GROQ_MODEL: 'qwen/qwen3.8-27b',
    });
    const groqService = new ReportsAiService(groqConfig, nlpService, {} as any, {} as any);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                '<think>razonamiento interno</think>{"executiveSummary":"Resumen real","keyInsights":["Insight 1"],"alerts":[],"recommendations":["Rec 1"]}',
            },
          },
        ],
      }),
    } as Response);

    const analysis = await groqService.generateReportAnalysis({
      entity: 'venta',
      totalRows: 2,
      rows: [
        { id_venta: 1, total: 100 },
        { id_venta: 2, total: 200 },
      ],
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.groq.com/openai/v1/chat/completions',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(analysis.executiveSummary).toBe('Resumen real');
    expect(analysis.engine).toBe('groq:qwen/qwen3.8-27b');
  });
});

