export enum FileFormat {
  svg,
  png,
}

export interface DefaultExtension {
  /**
   * name of the icon.
   */
  icon: string;
  /**
   * format of the icon
   */
  format?: FileFormat | string;
  /**
   * user customization: if false the extension won't be exported.
   */
  disabled?: boolean;
  /**
   * set this to true if you want to use a bundle icon.
   * This will override the `default` prefix with the one for files or folders.
   */
  useBundledIcon?: boolean;
}

export interface Extension extends DefaultExtension {
  /**
   * set of extensions associated to the icon.
   */
  extensions?: string[];
  /**
   * set it to true if the extension support light icons.
   */
  light?: boolean;
  /**
   * user customization: disables the specified extension.
   */
  overrides?: string;
  /**
   * user customization: extends the specified extension.
   */
  extends?: string;
}

export interface ExtensionCollection<T> {
  supported: T[];
}

export interface FileCollection extends ExtensionCollection<FileExtension> {
  default: FileDefault;
}

export interface FileDefault {
  file?: DefaultExtension;
  file_light?: DefaultExtension;
}

export interface FileExtension extends Extension {
  /** @interal */
  checked?: boolean;
  /**
   * set to true if the extension represents the whole file name.
   */
  filename?: boolean;
  /**
   * collection of languages associated to the icon.
   */
  languages?: Language[];
  /**
   * array of file names to generate with file extensions to associate to the icon.
   */
  filenamesGlob?: string[];
  /**
   * array of file extensions to generate with file names to associate to the icon.
   */
  extensionsGlob?: string[];
}

export interface FolderCollection extends ExtensionCollection<FolderExtension> {
  default: FolderDefault;
}

export interface FolderDefault {
  folder?: DefaultExtension;
  folder_light?: DefaultExtension;
  root_folder?: DefaultExtension;
  root_folder_light?: DefaultExtension;
}

export interface FolderExtension extends Extension {
  /** @interal */
  checked?: boolean;
}

export interface Language {
  ids: string | string[];
  knownExtensions?: string[];
  knownFilenames?: string[];
}

export interface SupportedExtensions {
  extensions: FileCollection;
}

export interface SupportedFolders {
  extensions: FolderCollection;
}
