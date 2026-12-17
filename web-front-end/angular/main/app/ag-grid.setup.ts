import { AllCommunityModule, ModuleRegistry, provideGlobalGridOptions, themeAlpine } from 'ag-grid-community';

ModuleRegistry.registerModules([AllCommunityModule]);
provideGlobalGridOptions({ theme: themeAlpine });
