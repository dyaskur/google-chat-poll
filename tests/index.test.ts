// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
import {app} from '../src';
import TaskHandler from '../src/handlers/TaskHandler';
import CommandHandler from '../src/handlers/CommandHandler';
import MessageHandler from '../src/handlers/MessageHandler';
import ActionHandler from '../src/handlers/ActionHandler';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.send = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function mockReq(body, method = 'POST') {
  return {method, body, hostname: 'localhost', ips: []};
}

describe('app', () => {
  it('rejects non-POST requests', async () => {
    const res = mockRes();
    await app(mockReq(undefined, 'GET'), res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('dispatches TASK events to TaskHandler', async () => {
    const spy = jest.spyOn(TaskHandler.prototype, 'process').mockResolvedValue(undefined);
    const res = mockRes();
    await app(mockReq({type: 'TASK', id: 'spaces/a/messages/b', action: 'close_poll'}), res);
    expect(spy).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith('');
  });

  it('dispatches slash commands to CommandHandler', async () => {
    const reply = {text: 'command'};
    jest.spyOn(CommandHandler.prototype, 'process').mockReturnValue(reply);
    const res = mockRes();
    await app(mockReq({type: 'MESSAGE', message: {slashCommand: {commandId: 1}, annotations: [{type: 'SLASH_COMMAND', slashCommand: {commandId: 1}}]}}), res);
    expect(res.json).toHaveBeenCalledWith(reply);
  });

  it('dispatches text messages to MessageHandler', async () => {
    const reply = {text: 'message'};
    jest.spyOn(MessageHandler.prototype, 'process').mockReturnValue(reply);
    const res = mockRes();
    await app(mockReq({type: 'MESSAGE', message: {text: '"q" "a" "b"'}}), res);
    expect(res.json).toHaveBeenCalledWith(reply);
  });

  it('replies with the default help text for an empty message', async () => {
    const res = mockRes();
    await app(mockReq({type: 'MESSAGE', message: {thread: {name: 't'}}}), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      thread: {name: 't'},
      actionResponse: {type: 'NEW_MESSAGE'},
    }));
  });

  it('dispatches card clicks to ActionHandler', async () => {
    const reply = {text: 'action'};
    jest.spyOn(ActionHandler.prototype, 'process').mockResolvedValue(reply);
    const res = mockRes();
    await app(mockReq({type: 'CARD_CLICKED', common: {invokedFunction: 'vote'}}), res);
    expect(res.json).toHaveBeenCalledWith(reply);
  });

  it.each(['ROOM', 'DM'])('sends a welcome card when added to a %s', async (spaceType) => {
    const res = mockRes();
    await app(mockReq({type: 'ADDED_TO_SPACE', space: {type: spaceType}}), res);
    const reply = res.json.mock.calls[0][0];
    expect(reply.actionResponse).toEqual({type: 'NEW_MESSAGE'});
    expect(reply.text).toBeTruthy();
    expect(reply.cardsV2).toHaveLength(1);
  });
});
