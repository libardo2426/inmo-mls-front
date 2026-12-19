import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { PermissionsProvider } from '@/lib/permissions';
import { agentRequestFixture, agentRequestPageFixture, meFixture } from '@/test/fixtures';
import { validConfig } from '@/test/mount';
import { server } from '@/test/server';
import { useAgentRequests } from './useAgentRequests';
import {
  useAnswerAgentRequest,
  useCloseAgentRequest,
  useCreateAgentRequest,
} from './useAgentRequestMutations';

const origin = 'http://localhost:3000';
const config = loadConfig({ __APP_CONFIG__: validConfig });
const client = createHttpClient({ config, origin });
const ID = agentRequestFixture().id;

function setup(respond: () => Response) {
  let lists = 0;
  server.use(
    http.get(`${origin}/v1/agent-requests/received`, () => {
      lists += 1;
      return HttpResponse.json(agentRequestPageFixture());
    }),
    http.post(`${origin}/v1/agent-requests/${ID}/answer`, respond),
    http.post(`${origin}/v1/agent-requests/${ID}/close`, respond),
    http.post(`${origin}/v1/agent-requests`, respond),
  );
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Providers config={config} queryClient={createQueryClient()} http={client}>
      <PermissionsProvider me={meFixture()}>{children}</PermissionsProvider>
    </Providers>
  );
  const view = renderHook(
    () => ({
      list: useAgentRequests('received', {}),
      answer: useAnswerAgentRequest(),
      close: useCloseAgentRequest(),
      create: useCreateAgentRequest(),
    }),
    { wrapper },
  );
  return { view, lists: () => lists };
}
const problem = (status: number) => () =>
  HttpResponse.json(
    { title: 'x', status, code: 'c' },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
const ok = () => HttpResponse.json(agentRequestFixture({ status: 'answered' }));

describe('mutaciones de solicitudes', () => {
  it('tras responder con éxito se vuelve a pedir la lista', async () => {
    const { view, lists } = setup(ok);
    await waitFor(() => expect(view.result.current.list.isSuccess).toBe(true));
    expect(lists()).toBe(1);
    await act(() => view.result.current.answer.mutateAsync({ id: ID, response: 'Sí' }));
    await waitFor(() => expect(lists()).toBe(2));
  });

  it('tras un 409 al cerrar también se refresca', async () => {
    const { view, lists } = setup(problem(409));
    await waitFor(() => expect(view.result.current.list.isSuccess).toBe(true));
    await act(async () => {
      await view.result.current.close.mutateAsync(ID).catch(() => undefined);
    });
    await waitFor(() => expect(lists()).toBe(2));
  });

  it('tras un 422 al responder no se refresca', async () => {
    const { view, lists } = setup(problem(422));
    await waitFor(() => expect(view.result.current.list.isSuccess).toBe(true));
    await act(async () => {
      await view.result.current.answer
        .mutateAsync({ id: ID, response: 'Sí' })
        .catch(() => undefined);
    });
    expect(lists()).toBe(1);
  });

  it('crear con éxito refresca', async () => {
    const { view, lists } = setup(ok);
    await waitFor(() => expect(view.result.current.list.isSuccess).toBe(true));
    await act(() =>
      view.result.current.create.mutateAsync({
        propertyId: agentRequestFixture().propertyId,
        kind: 'information',
        message: 'Hola',
      }),
    );
    await waitFor(() => expect(lists()).toBe(2));
  });
});
