import { beforeEach, describe, expect, it, vi } from 'vitest';

import actionsheet from './actionSheet/actionSheet';
import toast from './toast/toast';
import { getCommands, show } from './itemContextMenu';

const { refreshItem } = vi.hoisted(() => ({
    refreshItem: vi.fn()
}));

vi.mock('lib/jellyfin-apiclient', () => ({
    ServerConnections: {
        getApiClient: () => ({ refreshItem }),
        getApi: () => ({})
    }
}));
vi.mock('../scripts/browser', () => ({ default: { tv: false } }));
vi.mock('../scripts/clipboard', () => ({ copy: vi.fn() }));
vi.mock('../utils/dom', () => ({ default: {} }));
vi.mock('../lib/globalize', () => ({ default: { translate: key => key } }));
vi.mock('./actionSheet/actionSheet', () => ({ default: { show: vi.fn() } }));
vi.mock('./apphost', () => ({ appHost: { supports: () => false } }));
vi.mock('./router/appRouter', () => ({ appRouter: {} }));
vi.mock('./playback/playbackmanager', () => ({
    playbackManager: {
        canPlay: () => false,
        canQueue: () => false,
        getCurrentPlayer: () => null
    }
}));
vi.mock('./toast/toast', () => ({ default: vi.fn() }));
vi.mock('../scripts/settings/userSettings', () => ({}));

const movie = {
    Id: 'movie-id',
    ServerId: 'server-id',
    Type: 'Movie',
    MediaType: 'Video'
};
const administrator = { Policy: { IsAdministrator: true } };

beforeEach(() => {
    vi.clearAllMocks();
    refreshItem.mockReset();
});

describe('image refresh context menu', () => {
    it.each(['Movie', 'Series', 'Episode'])('offers the shortcut alongside metadata refresh for an administrator on %s', async Type => {
        const commands = await getCommands({ item: { ...movie, Type }, user: administrator });

        expect(commands).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: 'refresh', name: 'RefreshMetadata' }),
            expect.objectContaining({ id: 'refreshimages', name: 'RefreshImages' })
        ]));
    });

    it('hides the shortcut from a non-administrator', async () => {
        const commands = await getCommands({ item: movie, user: { Policy: { IsAdministrator: false } } });

        expect(commands.some(command => command.id === 'refreshimages')).toBe(false);
    });

    it.each([
        { ...movie, Id: 'local-movie' },
        { ...movie, Type: 'TvChannel' },
        { ...movie, Type: 'Program' },
        { ...movie, Type: 'Recording', Status: 'InProgress' }
    ])('omits the shortcut when metadata refresh is unavailable for $Type / $Id', async item => {
        const commands = await getCommands({ item, user: administrator });

        expect(commands.some(command => command.id === 'refreshimages')).toBe(false);
    });

    it('queues the full replacement once and acknowledges it only after the server accepts', async () => {
        let accept;
        refreshItem.mockReturnValue(new Promise(resolve => {
            accept = resolve;
        }));
        actionsheet.show.mockResolvedValue('refreshimages');

        const result = show({ item: movie, user: administrator });
        await vi.waitFor(() => expect(refreshItem).toHaveBeenCalledTimes(1));

        expect(refreshItem).toHaveBeenCalledWith(movie.Id, {
            Recursive: true,
            ImageRefreshMode: 'FullRefresh',
            MetadataRefreshMode: 'FullRefresh',
            ReplaceAllImages: true,
            RegenerateTrickplay: false,
            ReplaceAllMetadata: true
        });
        expect(toast).not.toHaveBeenCalled();

        accept();
        await expect(result).resolves.toMatchObject({ command: 'refreshimages' });
        expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshQueued');
        expect(actionsheet.show).toHaveBeenCalledTimes(1);
    });

    it('reports a failed request instead of claiming it was queued', async () => {
        const error = new Error('Refresh request failed');
        refreshItem.mockRejectedValue(error);
        actionsheet.show.mockResolvedValue('refreshimages');

        await expect(show({ item: movie, user: administrator })).rejects.toBe(error);

        expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshImagesFailed');
        expect(refreshItem).toHaveBeenCalledTimes(1);
    });
});
