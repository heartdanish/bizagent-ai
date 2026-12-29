import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth';
import { requireWrite } from '../middleware/rbac';
import { asyncHandler } from '../middleware/error';
import { badRequest, notFound } from '../utils/errors';
import { Dataset } from '../models';
import { DATASET_TYPES, DatasetType } from '../services/importSchemas';
import { parseFile, previewRows, importRows, rollbackDataset, datasetRecordsCsv, serializeDataset } from '../services/import';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (/\.(csv|txt|xlsx|xls|json)$/i.test(file.originalname)) cb(null, true);
    else cb(badRequest('Only CSV, XLSX or JSON files are allowed'));
  },
});
export const datasetsRouter = Router();
datasetsRouter.use(requireAuth);
const typeOf = (req: any): DatasetType => {
  const t = String(req.body?.type || '');
  if (!DATASET_TYPES.includes(t as DatasetType)) throw badRequest(`type must be one of ${DATASET_TYPES.join(', ')}`);
  return t as DatasetType;
};
datasetsRouter.get('/', asyncHandler(async (req, res) => {
  const datasets = await Dataset.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).lean();
  res.json({ datasets: datasets.map(serializeDataset) });
}));
datasetsRouter.post('/preview', requireWrite, upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('file is required (multipart field "file")');
  res.json(previewRows(typeOf(req), parseFile(req.file.buffer, req.file.originalname)));
}));
datasetsRouter.post('/import', requireWrite, upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('file is required (multipart field "file")');
  let mapping: Record<string, string> = {};
  try { mapping = typeof req.body.mapping === 'string' ? JSON.parse(req.body.mapping) : (req.body.mapping || {}); }
  catch { throw badRequest('mapping must be a JSON string'); }
  const type = typeOf(req);
  const rows = parseFile(req.file.buffer, req.file.originalname);
  if (!Object.keys(mapping).length) mapping = previewRows(type, rows).suggestedMapping;
  res.status(201).json(await importRows({ organizationId: req.user!.organizationId, userId: req.user!.id,
    type, fileName: req.file.originalname, rows, mapping }));
}));
datasetsRouter.delete('/:id', requireWrite, asyncHandler(async (req, res) => {
  const result = await rollbackDataset(req.user!.organizationId, req.params.id);
  if (!result) throw notFound('Dataset not found');
  res.json(result);
}));
datasetsRouter.get('/:id/download', asyncHandler(async (req, res) => {
  const dataset = await Dataset.findOne({ _id: req.params.id, organizationId: req.user!.organizationId }).lean();
  if (!dataset) throw notFound('Dataset not found');
  const csv = await datasetRecordsCsv(req.user!.organizationId, dataset);
  res.setHeader('content-type', 'text/csv');
  res.setHeader('content-disposition', `attachment; filename="dataset-${dataset.type}.csv"`);
  res.send(csv);
}));
