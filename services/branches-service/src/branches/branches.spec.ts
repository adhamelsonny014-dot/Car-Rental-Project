import { BranchesService } from './branches.service';

describe('BranchesService', () => {
  let model: any, service: BranchesService;
  beforeEach(() => {
    model = { findById: jest.fn(), create: jest.fn() };
    service = new BranchesService(model);
  });

  it('internal summary matches the contract { id, name, city, capacity } exactly', async () => {
    model.findById.mockResolvedValue({ _id: 'b1', name: 'Giza', city: 'Giza', capacity: 10, address: 'x', openingHours: 'y' });
    await expect(service.summary('b1')).resolves.toEqual({ id: 'b1', name: 'Giza', city: 'Giza', capacity: 10 });
  });

  it('unknown branch -> 404 BRANCH_NOT_FOUND', async () => {
    model.findById.mockResolvedValue(null);
    await expect(service.get('b1')).rejects.toMatchObject({ status: 404, response: { code: 'BRANCH_NOT_FOUND' } });
  });

  it('duplicate name -> 409 BRANCH_EXISTS', async () => {
    model.create.mockRejectedValue({ code: 11000 });
    await expect(service.create({ name: 'Giza' } as any)).rejects.toMatchObject({ status: 409, response: { code: 'BRANCH_EXISTS' } });
  });
});
