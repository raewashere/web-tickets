import QRCode from 'qrcode';
import { generateQrDataUrl, generateQrDataUrlSync } from './qr.utils';

jest.mock('qrcode', () => ({
  __esModule: true,
  default: {
    toDataURL: jest.fn(),
    toCanvas: jest.fn(),
  },
}));

describe('qr.utils', () => {
  const mockedQrCode = QRCode as jest.Mocked<typeof QRCode>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should generate a valid PNG data URL using QRCode.toDataURL', async () => {
    const fakeDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMg=';
    (mockedQrCode.toDataURL as jest.Mock).mockResolvedValue(fakeDataUrl);

    const url = await generateQrDataUrl('TICKETFLOW-AUTH-12345', 220);

    expect(url).toBe(fakeDataUrl);
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(mockedQrCode.toDataURL).toHaveBeenCalledWith('TICKETFLOW-AUTH-12345', {
      width: 220,
      margin: 3,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });
  });

  it('should return empty string when QRCode.toDataURL throws', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (mockedQrCode.toDataURL as jest.Mock).mockRejectedValue(new Error('Canvas error'));

    const res = await generateQrDataUrl('TICKETFLOW-AUTH-FAIL');

    expect(res).toBe('');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('should render synchronously via QRCode.toCanvas and canvas.toDataURL', () => {
    const fakeSyncUrl = 'data:image/png;base64,SYNC_QR_DATA';
    jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(fakeSyncUrl);

    const url = generateQrDataUrlSync('TICKETFLOW-AUTH-SYNC', 200);

    expect(mockedQrCode.toCanvas).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      'TICKETFLOW-AUTH-SYNC',
      {
        width: 200,
        margin: 3,
        errorCorrectionLevel: 'H',
      }
    );
    expect(url).toBe(fakeSyncUrl);
  });
});
