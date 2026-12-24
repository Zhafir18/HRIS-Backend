import { alsoOff } from './also-off';

const leave = (id: string, department_id: string | null, start_date: string, end_date: string) => ({
  start_date,
  end_date,
  user: { id, username: id.toUpperCase(), department_id },
});

describe('alsoOff', () => {
  const others = [
    leave('cici', 'it', '2027-03-05', '2027-03-08'),
    leave('budi', 'it', '2027-03-01', '2027-03-02'),
    leave('budi', 'it', '2027-03-04', '2027-03-04'),
    leave('hana', 'hr', '2027-03-01', '2027-03-31'),
  ];
  const names = (request: any) => alsoOff(request, others as any);

  it('names each colleague of the same department once, by overlap', () => {
    expect(names(leave('dodi', 'it', '2027-03-02', '2027-03-05'))).toEqual(['BUDI', 'CICI']);
    expect(names(leave('dodi', 'it', '2027-03-08', '2027-03-09'))).toEqual(['CICI']);
    expect(names(leave('dodi', 'it', '2027-03-09', '2027-03-09'))).toEqual([]);
  });

  it('leaves out the employee and people without a department', () => {
    expect(names(leave('budi', 'it', '2027-03-01', '2027-03-04'))).toEqual([]);
    expect(names(leave('dodi', null, '2027-03-01', '2027-03-31'))).toEqual([]);
  });
});
