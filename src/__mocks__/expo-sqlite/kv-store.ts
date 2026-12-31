const Storage = {
  getItemSync: jest.fn(() => null),
  setItemSync: jest.fn(),
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};

export default Storage;
