import { probarContratoRepositorio } from '../../tests/contratos/repositorio';
import { RepositorioMemoria } from './repositorioMemoria';

probarContratoRepositorio('memoria', async () => new RepositorioMemoria());
