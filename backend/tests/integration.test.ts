import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';

/** Integration against mongodb-memory-server (in-memory MongoDB, not a live deployment). */
let mongo: MongoMemoryServer;
const app = createApp();
let tokenA = ''; let tokenB = '';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
afterAll(async () => { await mongoose.disconnect(); if (mongo) await mongo.stop(); });

describe('health + auth + org isolation + RBAC (memory Mongo)', () => {
  it('health endpoint', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok' });
  });
  it('registers two organizations', async () => {
    const a = await request(app).post('/api/v1/auth/register')
      .send({ name: 'Owner A', email: 'a@example.in', password: 'password-a1', organizationName: 'Org A' });
    expect(a.status).toBe(201); tokenA = a.body.token;
    expect(a.body.user.role).toBe('business_owner');
    const b = await request(app).post('/api/v1/auth/register')
      .send({ name: 'Owner B', email: 'b@example.in', password: 'password-b1', organizationName: 'Org B' });
    expect(b.status).toBe(201); tokenB = b.body.token;
    expect(a.body.organization.id).not.toBe(b.body.organization.id);
  });
  it('imports products into org A only; org B sees nothing (isolation)', async () => {
    const csv = 'sku,name,price,cost,stock\nSKU-A1,Alpha Widget,500,300,25\nSKU-A2,Beta Gadget,900,500,5\n';
    const imp = await request(app).post('/api/v1/datasets/import')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('type', 'products')
      .field('mapping', JSON.stringify({ sku: 'sku', name: 'name', price: 'price', cost: 'cost', stock: 'stock' }))
      .attach('file', Buffer.from(csv), 'products.csv');
    expect(imp.status).toBe(201);
    expect(imp.body.imported).toBe(2);

    const overviewB = await request(app).get('/api/v1/analytics/overview').set('Authorization', `Bearer ${tokenB}`);
    expect(overviewB.status).toBe(200);
    expect(overviewB.body.kpis.totalProducts).toBe(0);
    expect(overviewB.body.kpis.netProfit).toBeNull();

    const overviewA = await request(app).get('/api/v1/analytics/overview').set('Authorization', `Bearer ${tokenA}`);
    expect(overviewA.body.kpis.totalProducts).toBe(2);
    expect(overviewA.body.dataSource.importedRecords).toBeGreaterThan(0);

    const datasetsB = await request(app).get('/api/v1/datasets').set('Authorization', `Bearer ${tokenB}`);
    expect(datasetsB.body.datasets).toHaveLength(0);

    // Rollback from the wrong org must 404, from the right org must delete.
    const datasetId = imp.body.dataset.id;
    const wrong = await request(app).delete(`/api/v1/datasets/${datasetId}`).set('Authorization', `Bearer ${tokenB}`);
    expect(wrong.status).toBe(404);
    const right = await request(app).delete(`/api/v1/datasets/${datasetId}`).set('Authorization', `Bearer ${tokenA}`);
    expect(right.status).toBe(200);
    expect(right.body.deleted).toBe(2);
  });
  it('viewer is read-only and analyst cannot manage team (HTTP level)', async () => {
    const mkViewer = await request(app).post('/api/v1/team').set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Viewer One', email: 'viewer@example.in', role: 'viewer', password: 'viewer-pass1' });
    expect(mkViewer.status).toBe(201);
    const mkAnalyst = await request(app).post('/api/v1/team').set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Analyst One', email: 'analyst@example.in', role: 'business_analyst', password: 'analyst-pass1' });
    expect(mkAnalyst.status).toBe(201);

    const viewerLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'viewer@example.in', password: 'viewer-pass1' });
    const blocked = await request(app).post('/api/v1/recommendations/generate')
      .set('Authorization', `Bearer ${viewerLogin.body.token}`);
    expect(blocked.status).toBe(403);
    const allowedRead = await request(app).get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${viewerLogin.body.token}`);
    expect(allowedRead.status).toBe(200);

    const analystLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'analyst@example.in', password: 'analyst-pass1' });
    const teamBlocked = await request(app).post('/api/v1/team')
      .set('Authorization', `Bearer ${analystLogin.body.token}`)
      .send({ name: 'Nope', email: 'nope@example.in', role: 'viewer' });
    expect(teamBlocked.status).toBe(403);
  });
  it('demo sign-in seeds labelled demo data and never returns a password', async () => {
    const demo = await request(app).post('/api/v1/auth/demo').send({});
    expect(demo.status).toBe(200);
    expect(JSON.stringify(demo.body)).not.toMatch(/password/i);
    const overview = await request(app).get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${demo.body.token}`);
    expect(overview.body.kpis.totalProducts).toBe(120);
    expect(overview.body.kpis.totalCustomers).toBe(350);
    expect(overview.body.kpis.netRevenue).toBeGreaterThan(0);
    expect(overview.body.kpis.netProfit).not.toBeNull();
    expect(overview.body.dataSource.label).toMatch(/demo/i);
    // second call reuses, does not duplicate
    const demo2 = await request(app).post('/api/v1/auth/demo').send({});
    const overview2 = await request(app).get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${demo2.body.token}`);
    expect(overview2.body.kpis.totalProducts).toBe(120);
  });
  it('assistant returns 503 AI_SERVICE_UNAVAILABLE when ai-service is down (no fabricated answer)', async () => {
    const res = await request(app).post('/api/v1/assistant/query')
      .set('Authorization', `Bearer ${tokenA}`).send({ question: 'Why did revenue change?' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_SERVICE_UNAVAILABLE');
  });
  it('reports generate a real PDF', async () => {
    const demo = await request(app).post('/api/v1/auth/demo').send({});
    const res = await request(app).post('/api/v1/reports')
      .set('Authorization', `Bearer ${demo.body.token}`)
      .send({ type: 'executive_summary', format: 'pdf' })
      .buffer(true).parse((r: any, cb: any) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/pdf/);
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });
});
